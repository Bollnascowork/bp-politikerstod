import { delaUppSidor } from "@/lib/ingest/chunk";
import { embedda, tillVektorLiteral } from "@/lib/ingest/embed";
import { skapaAdminklient } from "@/lib/supabase/admin";
import { DOKUMENT_BUCKET } from "@/lib/types";

/** Efter så här många misslyckade försök slutar jobbet att köas om. */
const MAX_FORSOK = 3;

/** Så många chunkrader per insert. Håller requesten under storleksgränsen. */
const INSERT_BATCH = 200;

export type JobbResultat = {
  jobb_id: string;
  document_id: string;
  status: "klar" | "fel";
  chunkar?: number;
  sidor?: number;
  fel?: string;
};

/**
 * Kör kön tills den är tom eller taket nås.
 *
 * Workern går medvetet via service role: den körs av Vercel Cron utan
 * användarsession och måste kunna skriva chunkar för dokument som ingen
 * enskild användare får läsa.
 */
export async function korKo(maxJobb = 5): Promise<JobbResultat[]> {
  const resultat: JobbResultat[] = [];

  for (let i = 0; i < maxJobb; i++) {
    const ett = await korNastaJobb();
    if (!ett) break;
    resultat.push(ett);
  }

  return resultat;
}

/** Tar nästa köade jobb. Returnerar null när kön är tom. */
export async function korNastaJobb(): Promise<JobbResultat | null> {
  const db = skapaAdminklient();

  const { data: kandidat } = await db
    .from("ingest_jobs")
    .select("id, document_id, forsok")
    .eq("status", "koad")
    .order("skapad", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (!kandidat) return null;

  // Villkoret på status gör anspråket säkert: kör två workers samtidigt
  // vinner bara den ena, den andra får noll rader och går vidare.
  const { data: anspraktaget } = await db
    .from("ingest_jobs")
    .update({ status: "pagar", uppdaterad: new Date().toISOString() })
    .eq("id", kandidat.id)
    .eq("status", "koad")
    .select("id")
    .maybeSingle();

  if (!anspraktaget) return null;

  try {
    const { chunkar, sidor } = await bearbeta(kandidat.document_id);

    await db
      .from("ingest_jobs")
      .update({
        status: "klar",
        fel: null,
        uppdaterad: new Date().toISOString(),
      })
      .eq("id", kandidat.id);

    return {
      jobb_id: kandidat.id,
      document_id: kandidat.document_id,
      status: "klar",
      chunkar,
      sidor,
    };
  } catch (fel) {
    const meddelande = fel instanceof Error ? fel.message : String(fel);
    const forsok = kandidat.forsok + 1;

    // Köa om tills taket nås — en tillfällig 429 från embeddings-API:et
    // ska inte döda dokumentet permanent.
    await db
      .from("ingest_jobs")
      .update({
        status: forsok >= MAX_FORSOK ? "fel" : "koad",
        forsok,
        fel: meddelande.slice(0, 1000),
        uppdaterad: new Date().toISOString(),
      })
      .eq("id", kandidat.id);

    console.error("[ingest] jobb misslyckades:", kandidat.id, meddelande);

    return {
      jobb_id: kandidat.id,
      document_id: kandidat.document_id,
      status: "fel",
      fel: meddelande,
    };
  }
}

async function bearbeta(
  documentId: string,
): Promise<{ chunkar: number; sidor: number }> {
  const db = skapaAdminklient();

  const { data: dokument, error: dokumentfel } = await db
    .from("documents")
    .select("id, titel, storage_path")
    .eq("id", documentId)
    .single();

  if (dokumentfel || !dokument) {
    throw new Error(`Dokumentet finns inte: ${dokumentfel?.message ?? ""}`);
  }
  if (!dokument.storage_path) {
    throw new Error("Dokumentet saknar fil i lagringen");
  }

  const { data: blob, error: nedladdningsfel } = await db.storage
    .from(DOKUMENT_BUCKET)
    .download(dokument.storage_path);

  if (nedladdningsfel || !blob) {
    throw new Error(
      `Kunde inte hämta filen: ${nedladdningsfel?.message ?? "okänt fel"}`,
    );
  }

  const bytes = new Uint8Array(await blob.arrayBuffer());
  // pdfjs laddas först här, inte när modulen importeras. Kraschar
  // laddningen (saknade filer i serverpaketet, fel Node-version) blir det
  // ett fel på jobbet, inte en tom 500 från hela rutten innan behörigheten
  // ens kontrollerats.
  const { extraheraSidor } = await import("@/lib/ingest/pdf");
  const sidor = await extraheraSidor(bytes);
  const chunkar = delaUppSidor(sidor);

  if (chunkar.length === 0) {
    // Nästan alltid en inskannad PDF utan textlager. Den behöver OCR,
    // vilket ligger utanför etapp 1 — men felet ska säga vad som är fel,
    // inte bara "0 chunkar".
    throw new Error(
      `Ingen text kunde extraheras ur ${sidor.length} sidor. Är PDF:en inskannad? Den behöver i så fall OCR-behandlas innan uppladdning.`,
    );
  }

  const vektorer = await embedda(chunkar.map((c) => c.text));

  if (vektorer.length !== chunkar.length) {
    throw new Error(
      `Fick ${vektorer.length} embeddings för ${chunkar.length} chunkar`,
    );
  }

  // Töm först, så att en omkörning inte dubblerar chunkarna.
  const { error: raderingsfel } = await db
    .from("chunks")
    .delete()
    .eq("document_id", documentId);

  if (raderingsfel) {
    throw new Error(`Kunde inte rensa gamla chunkar: ${raderingsfel.message}`);
  }

  for (let i = 0; i < chunkar.length; i += INSERT_BATCH) {
    const rader = chunkar.slice(i, i + INSERT_BATCH).map((chunk, j) => ({
      document_id: documentId,
      sidnummer: chunk.sidnummer,
      ordning: chunk.ordning,
      text: chunk.text,
      embedding: tillVektorLiteral(vektorer[i + j]),
    }));

    const { error: insertfel } = await db.from("chunks").insert(rader);
    if (insertfel) {
      throw new Error(`Kunde inte spara chunkar: ${insertfel.message}`);
    }
  }

  await db
    .from("documents")
    .update({ sidantal: sidor.length })
    .eq("id", documentId);

  return { chunkar: chunkar.length, sidor: sidor.length };
}
