import { createHash } from "node:crypto";

import { ORGAN, SPARRADE_ORGAN } from "@/lib/types";

/** Största PDF vi tar emot via server action. Se bodySizeLimit i next.config.ts. */
export const MAX_FILSTORLEK = 24 * 1024 * 1024;

export function sha256(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/** En PDF börjar alltid med "%PDF-". Filändelsen säger ingenting. */
export function arPdf(bytes: Uint8Array): boolean {
  const magi = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-
  return magi.every((b, i) => bytes[i] === b);
}

export function arGiltigtOrgan(organ: string): boolean {
  return ORGAN.some((o) => o.namn === organ);
}

export function arSparratOrgan(organ: string): boolean {
  return SPARRADE_ORGAN.includes(organ);
}

const TECKENKARTA: Record<string, string> = {
  å: "a",
  ä: "a",
  ö: "o",
  é: "e",
  è: "e",
  ü: "u",
};

/** "Barn- och utbildningsnämnden" → "barn-och-utbildningsnamnden" */
export function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/./g, (tecken) => TECKENKARTA[tecken] ?? tecken)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

/**
 * Sökväg i bucketen `dokument`. Hashen som filnamn gör att samma innehåll
 * aldrig kan hamna på två ställen, och att en ny version av en handling
 * får en egen fil i stället för att skriva över den gamla.
 */
export function storagePath(
  organ: string | null,
  datum: string | null,
  hash: string,
): string {
  const ar = (datum ?? "").slice(0, 4) || String(new Date().getFullYear());
  return `${slug(organ ?? "ovrigt") || "ovrigt"}/${ar}/${hash}.pdf`;
}

/** Tomt fält → null, så att kolumnen blir NULL i stället för tom sträng. */
export function tomTillNull(varde: FormDataEntryValue | null): string | null {
  const text = String(varde ?? "").trim();
  return text.length > 0 ? text : null;
}

/** Accepterar ÅÅÅÅ-MM-DD eller tomt. */
export function arGiltigtDatum(varde: string | null): boolean {
  if (varde === null) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(varde)) return false;
  const d = new Date(`${varde}T00:00:00Z`);
  return !Number.isNaN(d.getTime());
}
