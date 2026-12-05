import { datum } from "@/lib/format";
import type { Kalla, Sokträff } from "@/lib/types";

/** Organ som inte är kommunens — deras handlingar bär ingen GDPR-notis. */
const EGNA_ORGAN = ["Bollnäspartiet"];

/**
 * Numrerar träffarna. Numret är kopplingen mellan modellens [1] i texten
 * och källkortet under svaret, så det måste vara samma numrering i
 * kontexten som i det klienten får.
 */
export function tillKallor(traffar: Sokträff[]): Kalla[] {
  return traffar.map((t, i) => ({
    nummer: i + 1,
    document_id: t.document_id,
    titel: t.titel,
    organ: t.organ,
    motesdatum: t.motesdatum,
    sidnummer: t.sidnummer,
    utdrag: t.text,
  }));
}

/**
 * Bygger textblocket som skickas till modellen.
 *
 * Metadata står i huvudet på varje utdrag, inte i texten, så att modellen
 * kan bedöma aktualitet och organ utan att blanda in det i svaret.
 */
export function formateraUnderlag(kallor: Kalla[]): string {
  return kallor
    .map((k) => {
      const huvud = [
        k.titel,
        k.organ,
        k.motesdatum ? datum(k.motesdatum) : null,
        k.sidnummer ? `sida ${k.sidnummer}` : null,
      ]
        .filter(Boolean)
        .join(", ");

      return `[${k.nummer}] ${huvud}\n${k.utdrag}`;
    })
    .join("\n\n---\n\n");
}

/**
 * Kommunen anger att publicerade handlingar är GDPR-anpassade och inte
 * alltid återger originalets ordagranna lydelse, samt att begränsningar
 * kan förekomma enligt OSL. Notisen ska visas vid citat ur kommunens
 * handlingar (kravspec 5.2).
 */
export function behoverGdprNotis(kallor: Kalla[]): boolean {
  return kallor.some((k) => k.organ && !EGNA_ORGAN.includes(k.organ));
}

export const GDPR_NOTIS =
  "Kommunens publicerade handlingar är GDPR-anpassade och återger inte alltid originalets ordagranna lydelse. Begränsningar kan förekomma enligt offentlighets- och sekretesslagen.";
