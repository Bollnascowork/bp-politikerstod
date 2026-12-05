import type { Sida } from "@/lib/ingest/pdf";

export type Chunk = {
  sidnummer: number;
  ordning: number;
  text: string;
};

/**
 * Cirka 800 token per chunk med 100 tokens överlapp, mätt i tecken.
 *
 * En riktig tokenizer hade gett exaktare gränser, men skulle kosta ett
 * beroende till och en modellspecifik bindning. Gränsen behöver inte vara
 * exakt — den behöver vara stabil och ligga med marginal under modellens
 * tak. Svensk text går på ungefär 3,5 tecken per token för
 * text-embedding-3-small.
 */
const TECKEN_PER_TOKEN = 3.5;
export const MAX_TECKEN = Math.round(800 * TECKEN_PER_TOKEN); // 2800
export const OVERLAPP_TECKEN = Math.round(100 * TECKEN_PER_TOKEN); // 350

/** Kortare än så är oftast sidhuvud, sidfot eller ett löst sidnummer. */
const MIN_TECKEN = 60;

/**
 * Delar upp dokumentet i chunkar, en sida i taget.
 *
 * Chunkar korsar aldrig en sidgräns. Det kostar lite kvalitet när ett
 * stycke fortsätter på nästa sida, men gör att varje chunk har ett entydigt
 * sidnummer — och utan entydigt sidnummer kan källhänvisningen inte öppna
 * rätt sida i PDF:en.
 */
export function delaUppSidor(sidor: Sida[]): Chunk[] {
  const chunkar: Chunk[] = [];
  let ordning = 0;

  for (const sida of sidor) {
    for (const text of delaUppText(sida.text)) {
      chunkar.push({ sidnummer: sida.nummer, ordning, text });
      ordning++;
    }
  }

  return chunkar;
}

/**
 * Bryter i första hand vid styckebrott, i andra hand vid radslut och i
 * sista hand mitt i texten. Ett stycke som ryms helt i en chunk är alltid
 * bättre än en chunk som slutar mitt i en mening.
 */
export function delaUppText(text: string): string[] {
  const rensad = text.trim();
  if (rensad.length === 0) return [];
  if (rensad.length <= MAX_TECKEN) {
    return rensad.length >= MIN_TECKEN ? [rensad] : [];
  }

  const bitar: string[] = [];
  let start = 0;

  while (start < rensad.length) {
    const slutGrans = Math.min(start + MAX_TECKEN, rensad.length);

    let slut = slutGrans;
    if (slutGrans < rensad.length) {
      // Leta bakåt efter en naturlig brytpunkt, men inte längre än halva
      // chunken — annars blir bitarna orimligt korta.
      const minsta = start + Math.floor(MAX_TECKEN / 2);
      const stycke = rensad.lastIndexOf("\n\n", slutGrans);
      const rad = rensad.lastIndexOf("\n", slutGrans);
      const mening = rensad.lastIndexOf(". ", slutGrans);

      const kandidat = [stycke, rad, mening].filter((i) => i > minsta);
      if (kandidat.length > 0) slut = Math.max(...kandidat);
    }

    const bit = rensad.slice(start, slut).trim();
    if (bit.length >= MIN_TECKEN) bitar.push(bit);

    if (slut >= rensad.length) break;
    start = Math.max(slut - OVERLAPP_TECKEN, start + 1);
  }

  return bitar;
}
