import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";

import { hamtaAnvandare } from "@/lib/auth";
import { korKo } from "@/lib/ingest/kor";

// pdfjs och embeddings behöver Node, inte edge. Bearbetningen av en tjock
// kallelse tar tid — 300 sekunder är taket på Vercel Pro.
export const runtime = "nodejs";
export const maxDuration = 300;
export const dynamic = "force-dynamic";

const MAX_JOBB = 5;

/**
 * Kör ingest-kön.
 *
 * Två sätt att komma in: Vercel Cron med `Authorization: Bearer
 * $CRON_SECRET`, eller en inloggad admin som trycker på knappen. Rutten är
 * undantagen från proxyns inloggningskrav, så auktoriseringen här är den
 * enda som finns.
 */
export async function POST(request: NextRequest) {
  if (!(await arAuktoriserad(request))) {
    return Response.json({ fel: "Ej behörig" }, { status: 401 });
  }

  const antal = Number(request.nextUrl.searchParams.get("antal") ?? MAX_JOBB);
  const maxJobb = Number.isFinite(antal)
    ? Math.min(Math.max(Math.trunc(antal), 1), MAX_JOBB)
    : MAX_JOBB;

  try {
    const resultat = await korKo(maxJobb);

    return Response.json({
      korda: resultat.length,
      klara: resultat.filter((r) => r.status === "klar").length,
      fel: resultat.filter((r) => r.status === "fel").length,
      resultat,
    });
  } catch (fel) {
    const meddelande = fel instanceof Error ? fel.message : String(fel);
    console.error("[api/ingest] oväntat fel:", meddelande);
    return Response.json({ fel: meddelande }, { status: 500 });
  }
}

async function arAuktoriserad(request: NextRequest): Promise<boolean> {
  const hemlighet = process.env.CRON_SECRET;
  const header = request.headers.get("authorization");

  if (hemlighet && header?.startsWith("Bearer ")) {
    if (likaKonstantTid(header.slice(7), hemlighet)) return true;
  }

  // Annars: inloggad admin.
  const anvandare = await hamtaAnvandare();
  return anvandare?.profil?.aktiv === true && anvandare.profil.roll === "admin";
}

/**
 * Jämförelse i konstant tid. En vanlig `===` avslöjar hur många tecken
 * som stämmer via svarstiden, vilket gör hemligheten gissningsbar.
 */
function likaKonstantTid(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}
