import { datum, korta } from "@/lib/format";
import type { Kalla } from "@/lib/types";

/**
 * Källkortet under ett svar. Numret motsvarar hänvisningen [1] i texten.
 *
 * Hela kortet är en länk som öppnar PDF:en på rätt sida i en ny flik —
 * ny flik för att man inte ska tappa chatten när man kontrollerar en
 * källa mitt i en förberedelse.
 */
export function Kallkort({ kalla }: { kalla: Kalla }) {
  const rader = [
    kalla.organ,
    kalla.motesdatum ? datum(kalla.motesdatum) : null,
    kalla.sidnummer ? `sida ${kalla.sidnummer}` : null,
  ].filter(Boolean);

  const href = kalla.sidnummer
    ? `/dokument/${kalla.document_id}/visa?sida=${kalla.sidnummer}`
    : `/dokument/${kalla.document_id}/visa`;

  return (
    <li id={`kalla-${kalla.nummer}`} className="scroll-mt-4">
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="block rounded-lg border border-bp-dis p-3 transition hover:border-bp-mauve hover:bg-bp-dis/40"
      >
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-bp-plommon text-xs font-medium text-white">
            {kalla.nummer}
          </span>

          <div className="min-w-0">
            <p className="font-medium text-bp-svart underline-offset-2 group-hover:underline">
              {kalla.titel}
            </p>
            {rader.length > 0 ? (
              <p className="mt-0.5 text-sm text-neutral-600">
                {rader.join(" · ")}
              </p>
            ) : null}
            <p className="mt-1.5 text-sm text-neutral-700">
              {korta(kalla.utdrag, 220)}
            </p>
            <p className="mt-1.5 text-sm font-medium text-bp-plommon">
              Öppna {kalla.sidnummer ? `sida ${kalla.sidnummer}` : "dokumentet"}
              <span aria-hidden="true"> →</span>
            </p>
          </div>
        </div>
      </a>
    </li>
  );
}
