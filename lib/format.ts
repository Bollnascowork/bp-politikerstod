/** All datum- och tidsformatering sker i svensk tid, serverside som klientside. */
export const TIDSZON = "Europe/Stockholm";

const datumFormat = new Intl.DateTimeFormat("sv-SE", {
  timeZone: TIDSZON,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const datumTidFormat = new Intl.DateTimeFormat("sv-SE", {
  timeZone: TIDSZON,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

/** "2026-08-15". Tomt om värdet saknas. */
export function datum(varde: string | Date | null | undefined): string {
  if (!varde) return "";
  const d = typeof varde === "string" ? nyDate(varde) : varde;
  return d ? datumFormat.format(d) : "";
}

const datumLangtFormat = new Intl.DateTimeFormat("sv-SE", {
  timeZone: TIDSZON,
  year: "numeric",
  month: "long",
  day: "numeric",
});

/** "5 december 2026", för löptext i gränssnittet. Tomt om värdet saknas. */
export function datumLangt(varde: string | Date | null | undefined): string {
  if (!varde) return "";
  const d = typeof varde === "string" ? nyDate(varde) : varde;
  return d ? datumLangtFormat.format(d) : "";
}

/** "2026-08-15 14:32". Tomt om värdet saknas. */
export function datumTid(varde: string | Date | null | undefined): string {
  if (!varde) return "";
  const d = typeof varde === "string" ? nyDate(varde) : varde;
  return d ? datumTidFormat.format(d) : "";
}

/**
 * Ett rent datum ur Postgres ("2026-08-15") saknar tidszon. Tolkas det som
 * lokal tid kan det hoppa en dag. Lås det till UTC-midnatt.
 */
function nyDate(varde: string): Date | null {
  const text = /^\d{4}-\d{2}-\d{2}$/.test(varde) ? `${varde}T00:00:00Z` : varde;
  const d = new Date(text);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Dagens datum i svensk tid som "ÅÅÅÅ-MM-DD", för date-inputs. */
export function idagISO(): string {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: TIDSZON,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/** Kortar text till en läsbar längd utan att klippa mitt i ett ord. */
export function korta(text: string, maxTecken = 240): string {
  const rensad = text.replace(/\s+/g, " ").trim();
  if (rensad.length <= maxTecken) return rensad;
  const brytpunkt = rensad.lastIndexOf(" ", maxTecken);
  return `${rensad.slice(0, brytpunkt > 0 ? brytpunkt : maxTecken)}…`;
}
