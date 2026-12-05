import type { NextRequest } from "next/server";

import { hamtaAnvandare } from "@/lib/auth";
import { skapaAdminklient } from "@/lib/supabase/admin";
import { skapaServerklient } from "@/lib/supabase/server";
import { DOKUMENT_BUCKET } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Signerad URL lever bara tills webbläsaren hunnit följa omdirigeringen. */
const GILTIG_SEKUNDER = 60;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Öppnar ett dokument på rätt sida.
 *
 * Åtkomsten avgörs av om dokumentraden syns för användaren genom RLS.
 * Den signerade URL:en skapas med service role och går förbi Storage-
 * policyn, så kontrollen här är det enda som skyddar den vägen. Storage-
 * policyn (0002_sakerhetsfixar.sql) skyddar i sin tur direktanrop mot
 * Storage-API:t med användarens egen token.
 */
export async function GET(
  request: NextRequest,
  ctx: RouteContext<"/dokument/[id]/visa">,
) {
  const anvandare = await hamtaAnvandare();
  if (!anvandare?.profil?.aktiv) {
    return Response.json({ fel: "Ej behörig" }, { status: 401 });
  }

  const { id } = await ctx.params;
  if (!UUID.test(id)) {
    return Response.json({ fel: "Ogiltigt dokument-id" }, { status: 400 });
  }

  const supabase = await skapaServerklient();

  // Syns raden inte för den här användaren finns dokumentet inte, sett
  // härifrån. Svara 404 och inte 403 — annars går det att kartlägga vilka
  // strategidokument som existerar genom att prova id:n.
  const { data: dokument } = await supabase
    .from("documents")
    .select("id, titel, storage_path, sekretessniva")
    .eq("id", id)
    .maybeSingle();

  if (!dokument) {
    return Response.json({ fel: "Dokumentet finns inte" }, { status: 404 });
  }
  if (!dokument.storage_path) {
    return Response.json(
      { fel: "Dokumentet saknar fil i lagringen" },
      { status: 404 },
    );
  }

  const sida = lasSidnummer(request.nextUrl.searchParams.get("sida"));

  const admin = skapaAdminklient();
  const { data: signerad, error } = await admin.storage
    .from(DOKUMENT_BUCKET)
    .createSignedUrl(dokument.storage_path, GILTIG_SEKUNDER);

  if (error || !signerad) {
    console.error("[dokument/visa] kunde inte signera URL:", error?.message);
    return Response.json({ fel: "Kunde inte öppna dokumentet" }, { status: 500 });
  }

  // Kravspecen kräver loggning av åtkomst till strategidokument.
  // audit_log har ingen INSERT-policy, så skrivningen går via service role.
  if (dokument.sekretessniva === "strategi") {
    await admin.from("audit_log").insert({
      user_id: anvandare.profil.id,
      handelse: "strategidokument_oppnat",
      document_id: dokument.id,
      detaljer: { titel: dokument.titel, sida },
    });
  }

  // Fragmentet #page=N tolkas av webbläsarnas inbyggda PDF-läsare. Ligger
  // det i Location vinner det över ett eventuellt fragment i den
  // ursprungliga adressen.
  const mal = sida ? `${signerad.signedUrl}#page=${sida}` : signerad.signedUrl;

  return Response.redirect(mal, 307);
}

function lasSidnummer(varde: string | null): number | null {
  if (!varde) return null;
  const n = Number(varde);
  return Number.isInteger(n) && n > 0 && n < 100_000 ? n : null;
}
