import { datumLangt } from "@/lib/format";

/**
 * Siffror som används i utbildningen och som ändras över tid. De står
 * bara här, aldrig inskrivna i MDX-texten, så att en uppdatering slår
 * igenom överallt.
 *
 * Befolkningen: senaste kvartalssiffran från SCB. Uppdateras från
 * veckobevakningen (scripts/uppdatera-befolkning.mjs, körs varje måndag
 * av .github/workflows/befolkning.yml). Källa: SCB, tabell BE0101A/BefolkManadCKM
 * (Folkmängden per månad), region 2183 Bollnäs, ålder totalt.
 */
export const BEFOLKNING = {
  antal: 25_947,
  per: "2026-09-30",
  kalla: "SCB",
} as const;

/** Partiets långsiktiga mål, partiprogrammet 2025–2034. */
export const VISION_INVANARE = 30_000;

const tal = new Intl.NumberFormat("sv-SE");

/** "25 947 (SCB, 30 september 2026)" */
export const befolkningMedKalla = `${tal.format(BEFOLKNING.antal)} (${BEFOLKNING.kalla}, ${datumLangt(BEFOLKNING.per)})`;

/** Hur många fler invånare som behövs för att nå visionen, avrundat till hundratal. */
export const invanareKvarTillVisionen = tal.format(
  Math.round((VISION_INVANARE - BEFOLKNING.antal) / 100) * 100,
);
