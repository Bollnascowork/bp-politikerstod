"use server";

import { revalidatePath } from "next/cache";

import { kravRoll } from "@/lib/auth";
import { korKo } from "@/lib/ingest/kor";
import {
  MAX_FILSTORLEK,
  arGiltigtDatum,
  arGiltigtOrgan,
  arPdf,
  arSparratOrgan,
  sha256,
  storagePath,
  tomTillNull,
} from "@/lib/dokument";
import { skapaAdminklient } from "@/lib/supabase/admin";
import { skapaServerklient } from "@/lib/supabase/server";
import {
  DOKUMENTTYPER,
  DOKUMENT_BUCKET,
  SEKRETESSNIVAER,
  type Dokumenttyp,
  type Sekretessniva,
} from "@/lib/types";

export type UppladdningStatus =
  | { status: "vantar" }
  | { status: "klar"; titel: string }
  | { status: "fel"; meddelande: string };

export type KoStatus =
  | { status: "vantar" }
  | { status: "klar"; meddelande: string }
  | { status: "fel"; meddelande: string };

function fel(meddelande: string): UppladdningStatus {
  return { status: "fel", meddelande };
}

/**
 * Bucketen `dokument` har policyer för select och insert, men ingen för
 * delete. Städning av en halvfärdig uppladdning måste därför gå via
 * service role — annars misslyckas den utan att säga till.
 */
async function taBortFil(sokvag: string): Promise<void> {
  const { error } = await skapaAdminklient()
    .storage.from(DOKUMENT_BUCKET)
    .remove([sokvag]);

  if (error) {
    console.error("[admin/dokument] kunde inte städa bort fil:", sokvag, error);
  }
}

/**
 * Laddar upp en PDF, skriver metadata och köar den för bearbetning.
 *
 * Server actions är POST-endpoints som vem som helst kan anropa — att
 * formuläret bara renderas för admin är ingen spärr. Därför börjar den
 * här med `kravRoll("admin")` och validerar varje fält som otillförlitligt.
 */
export async function laddaUppDokument(
  _tidigare: UppladdningStatus,
  formData: FormData,
): Promise<UppladdningStatus> {
  const { profil } = await kravRoll("admin");
  const supabase = await skapaServerklient();

  // --- Läs och validera fält -------------------------------------------

  const fil = formData.get("fil");
  if (!(fil instanceof File) || fil.size === 0) {
    return fel("Välj en PDF-fil.");
  }
  if (fil.size > MAX_FILSTORLEK) {
    const mb = Math.round(MAX_FILSTORLEK / 1024 / 1024);
    return fel(`Filen är för stor. Max ${mb} MB.`);
  }

  const titel = tomTillNull(formData.get("titel"));
  if (!titel) return fel("Ange en titel.");

  const dokumenttyp = String(formData.get("dokumenttyp") ?? "");
  if (!DOKUMENTTYPER.includes(dokumenttyp as Dokumenttyp)) {
    return fel("Välj en dokumenttyp.");
  }

  const sekretessniva = String(formData.get("sekretessniva") ?? "");
  if (!SEKRETESSNIVAER.includes(sekretessniva as Sekretessniva)) {
    return fel("Välj en sekretessnivå.");
  }

  const organ = tomTillNull(formData.get("organ"));
  if (organ && !arGiltigtOrgan(organ)) {
    return fel("Okänt organ.");
  }
  if (organ && arSparratOrgan(organ)) {
    // Kravspec 7: ledamöter i socialnämnden och överförmyndarnämnden
    // hanterar individärenden under sekretess. Handlingar därifrån får
    // aldrig laddas upp hit.
    return fel(
      `${organ} är spärrad. Handlingar därifrån kan innehålla sekretessbelagda individärenden och får inte laddas upp.`,
    );
  }

  const motesdatum = tomTillNull(formData.get("motesdatum"));
  const giltigFran = tomTillNull(formData.get("giltig_fran"));
  const giltigTill = tomTillNull(formData.get("giltig_till"));

  for (const [namn, varde] of [
    ["Mötesdatum", motesdatum],
    ["Giltig från", giltigFran],
    ["Giltig till", giltigTill],
  ] as const) {
    if (!arGiltigtDatum(varde)) return fel(`${namn} har ett ogiltigt datum.`);
  }

  if (giltigFran && giltigTill && giltigTill < giltigFran) {
    return fel("Giltig till kan inte vara före giltig från.");
  }

  if (formData.get("bekraftat") !== "ja") {
    return fel(
      "Bekräfta att dokumentet inte innehåller sekretessbelagda uppgifter.",
    );
  }

  // --- Läs filen en gång, använd bytes till allt ------------------------

  const bytes = new Uint8Array(await fil.arrayBuffer());

  if (!arPdf(bytes)) {
    return fel("Filen är inte en PDF.");
  }

  const hash = sha256(bytes);

  const { data: befintlig } = await supabase
    .from("documents")
    .select("id, titel")
    .eq("innehalls_hash", hash)
    .maybeSingle();

  if (befintlig) {
    return fel(`Dokumentet finns redan uppladdat som "${befintlig.titel}".`);
  }

  // --- Ladda upp och skriv rader ----------------------------------------

  const sokvag = storagePath(organ, motesdatum ?? giltigFran, hash);

  const { error: uppladdningsfel } = await supabase.storage
    .from(DOKUMENT_BUCKET)
    .upload(sokvag, bytes, {
      contentType: "application/pdf",
      upsert: false,
    });

  // "already exists" betyder att filen finns men saknar dokumentrad —
  // en tidigare halvfärdig uppladdning. Fortsätt och skriv raden.
  if (uppladdningsfel && !/exists/i.test(uppladdningsfel.message)) {
    console.error("[admin/dokument] uppladdning misslyckades:", uppladdningsfel);
    return fel(`Uppladdningen misslyckades: ${uppladdningsfel.message}`);
  }

  const { data: dokument, error: dokumentfel } = await supabase
    .from("documents")
    .insert({
      titel,
      organ,
      dokumenttyp,
      motesdatum,
      storage_path: sokvag,
      innehalls_hash: hash,
      sekretessniva: sekretessniva as Sekretessniva,
      giltig_fran: giltigFran,
      giltig_till: giltigTill,
      uppladdad_av: profil.id,
    })
    .select("id")
    .single();

  if (dokumentfel || !dokument) {
    // Städa bort filen, annars blir den en föräldralös blob i bucketen.
    // Bucketen har bara policyer för select och insert — borttagning
    // kräver service role, annars misslyckas städningen tyst.
    await taBortFil(sokvag);
    console.error("[admin/dokument] kunde inte skapa dokumentrad:", dokumentfel);
    return fel(`Kunde inte spara metadata: ${dokumentfel?.message ?? "okänt fel"}`);
  }

  const { error: jobbfel } = await supabase
    .from("ingest_jobs")
    .insert({ document_id: dokument.id });

  if (jobbfel) {
    await supabase.from("documents").delete().eq("id", dokument.id);
    await taBortFil(sokvag);
    console.error("[admin/dokument] kunde inte köa jobb:", jobbfel);
    return fel(`Kunde inte köa dokumentet för bearbetning: ${jobbfel.message}`);
  }

  // audit_log har ingen INSERT-policy — skrivning sker med service role.
  const admin = skapaAdminklient();
  await admin.from("audit_log").insert({
    user_id: profil.id,
    handelse: "dokument_uppladdat",
    document_id: dokument.id,
    detaljer: {
      titel,
      organ,
      dokumenttyp,
      sekretessniva,
      storlek_byte: fil.size,
      filnamn: fil.name,
    },
  });

  revalidatePath("/admin/dokument");

  return { status: "klar", titel };
}

/**
 * Kör ingest-kön från adminvyn. Samma kod som `/api/ingest`, men startad
 * av en människa i stället för av Vercel Cron.
 */
export async function korIngestKo(
  _tidigare: KoStatus,
  _formData: FormData,
): Promise<KoStatus> {
  await kravRoll("admin");

  try {
    const resultat = await korKo(5);

    if (resultat.length === 0) {
      revalidatePath("/admin/dokument");
      return { status: "klar", meddelande: "Kön är tom." };
    }

    const klara = resultat.filter((r) => r.status === "klar");
    const felade = resultat.filter((r) => r.status === "fel");
    const chunkar = klara.reduce((summa, r) => summa + (r.chunkar ?? 0), 0);

    revalidatePath("/admin/dokument");

    const delar = [
      `${klara.length} dokument bearbetade`,
      klara.length > 0 ? `${chunkar} chunkar` : null,
      felade.length > 0 ? `${felade.length} med fel` : null,
    ].filter(Boolean);

    return { status: "klar", meddelande: `${delar.join(", ")}.` };
  } catch (fel) {
    const meddelande = fel instanceof Error ? fel.message : String(fel);
    console.error("[admin/dokument] kön misslyckades:", meddelande);
    return { status: "fel", meddelande };
  }
}

/**
 * Köar om ett jobb som gett upp.
 *
 * Efter tre misslyckade försök sätts jobbet till `fel` och plockas inte
 * upp igen. Var orsaken tillfällig — en saknad nyckel, ett avbrott hos
 * embeddings-API:et — är dokumentet annars strandat, och enda vägen
 * tillbaka går via SQL.
 */
export async function koaOmJobb(formData: FormData): Promise<void> {
  await kravRoll("admin");

  const jobbId = String(formData.get("jobb_id") ?? "");
  if (!jobbId) return;

  const supabase = await skapaServerklient();
  const { error } = await supabase
    .from("ingest_jobs")
    .update({
      status: "koad",
      forsok: 0,
      fel: null,
      uppdaterad: new Date().toISOString(),
    })
    .eq("id", jobbId)
    .eq("status", "fel");

  if (error) {
    console.error("[admin/dokument] kunde inte köa om jobb:", error.message);
  }

  revalidatePath("/admin/dokument");
}
