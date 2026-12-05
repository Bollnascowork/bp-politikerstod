"use client";

import { useEffect, useRef, useState } from "react";

import { GDPR_NOTIS } from "@/lib/chat/kallor";
import { ORGAN, type ChattHandelse, type Kalla } from "@/lib/types";

import { Kallkort } from "./kallkort";
import { Svarstext } from "./svarstext";

export type Tur =
  | { roll: "user"; text: string }
  | {
      roll: "assistant";
      text: string;
      kallor: Kalla[];
      gdprNotis: boolean;
      fel?: string;
    };

/** Så många turer skickas med som historik. Ska matcha serverns tak. */
const HISTORIK_TURER = 6;

export function Chatt({
  startTurer = [],
  startKonversation = null,
}: {
  startTurer?: Tur[];
  startKonversation?: string | null;
}) {
  const [turer, setTurer] = useState<Tur[]>(startTurer);
  const [konversationId, setKonversationId] = useState<string | null>(
    startKonversation,
  );
  const [fraga, setFraga] = useState("");
  const [organ, setOrgan] = useState("");
  const [franDatum, setFranDatum] = useState("");
  const [skickar, setSkickar] = useState(false);

  const slutetRef = useRef<HTMLDivElement>(null);
  const faltRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    slutetRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [turer]);

  async function skicka(text: string) {
    const rensad = text.trim();
    if (!rensad || skickar) return;

    const historik = turer.slice(-HISTORIK_TURER).map((t) => ({
      roll: t.roll,
      text: t.text,
    }));

    setTurer((tidigare) => [
      ...tidigare,
      { roll: "user", text: rensad },
      { roll: "assistant", text: "", kallor: [], gdprNotis: false },
    ]);
    setFraga("");
    setSkickar(true);

    // Uppdaterar bara den sista turen, som alltid är den vi strömmar in i.
    const uppdateraSvar = (andra: (tur: Tur & { roll: "assistant" }) => Tur) =>
      setTurer((tidigare) => {
        const kopia = [...tidigare];
        const sista = kopia[kopia.length - 1];
        if (sista?.roll === "assistant") kopia[kopia.length - 1] = andra(sista);
        return kopia;
      });

    try {
      const svar = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fraga: rensad,
          organ: organ || null,
          franDatum: franDatum || null,
          historik,
          konversationId,
        }),
      });

      if (!svar.ok || !svar.body) {
        const kropp = await svar.json().catch(() => null);
        throw new Error(kropp?.fel ?? `Servern svarade ${svar.status}`);
      }

      const lasare = svar.body.getReader();
      const avkodare = new TextDecoder();
      let buffert = "";

      for (;;) {
        const { done, value } = await lasare.read();
        if (done) break;

        buffert += avkodare.decode(value, { stream: true });

        // NDJSON: en händelse per rad. Sista biten kan vara halv och
        // sparas till nästa varv.
        const rader = buffert.split("\n");
        buffert = rader.pop() ?? "";

        for (const rad of rader) {
          if (!rad.trim()) continue;

          let handelse: ChattHandelse;
          try {
            handelse = JSON.parse(rad);
          } catch {
            continue;
          }

          if (handelse.typ === "konversation") {
            setKonversationId(handelse.id);
          } else if (handelse.typ === "kallor") {
            uppdateraSvar((tur) => ({
              ...tur,
              kallor: handelse.kallor,
              gdprNotis: handelse.gdprNotis,
            }));
          } else if (handelse.typ === "text") {
            uppdateraSvar((tur) => ({
              ...tur,
              text: tur.text + handelse.text,
            }));
          } else if (handelse.typ === "fel") {
            uppdateraSvar((tur) => ({ ...tur, fel: handelse.meddelande }));
          }
        }
      }
    } catch (fel) {
      const meddelande = fel instanceof Error ? fel.message : String(fel);
      uppdateraSvar((tur) => ({ ...tur, fel: meddelande }));
    } finally {
      setSkickar(false);
      faltRef.current?.focus();
    }
  }

  return (
    <div className="flex min-h-[calc(100dvh-13rem)] flex-col">
      <div className="flex-1 space-y-6">
        {turer.length === 0 ? <Tomvy /> : null}

        {turer.map((tur, i) =>
          tur.roll === "user" ? (
            <p
              key={i}
              className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-bp-dis px-4 py-2.5 text-bp-svart"
            >
              {tur.text}
            </p>
          ) : (
            <div key={i} className="space-y-3">
              {tur.text ? (
                <Svarstext text={tur.text} />
              ) : tur.fel ? null : (
                <p className="text-neutral-500">Söker i underlaget…</p>
              )}

              {tur.fel ? (
                <p className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">
                  {tur.fel}
                </p>
              ) : null}

              {tur.kallor.length > 0 ? (
                <div>
                  <p className="mb-2 text-sm font-medium text-neutral-600">
                    Källor
                  </p>
                  <ul className="space-y-2">
                    {tur.kallor.map((kalla) => (
                      <Kallkort key={kalla.nummer} kalla={kalla} />
                    ))}
                  </ul>

                  {tur.gdprNotis ? (
                    <p className="mt-2 text-xs text-neutral-500">
                      {GDPR_NOTIS}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>
          ),
        )}

        <div ref={slutetRef} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void skicka(fraga);
        }}
        className="sticky bottom-16 mt-6 space-y-2 bg-white pt-2 sm:bottom-0"
      >
        <details className="text-sm">
          <summary className="cursor-pointer text-neutral-600">
            Filtrera på organ och tidsperiod
          </summary>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <select
              value={organ}
              onChange={(e) => setOrgan(e.target.value)}
              aria-label="Organ"
              className="w-full rounded-lg border border-neutral-300 px-3 py-2.5 text-base outline-none focus:border-bp-plommon focus:ring-1 focus:ring-bp-plommon"
            >
              <option value="">Alla organ</option>
              {ORGAN.filter((o) => !o.sparrad).map((o) => (
                <option key={o.namn} value={o.namn}>
                  {o.namn}
                </option>
              ))}
            </select>

            <input
              type="date"
              value={franDatum}
              onChange={(e) => setFranDatum(e.target.value)}
              aria-label="Från och med mötesdatum"
              className="w-full rounded-lg border border-neutral-300 px-3 py-2.5 text-base outline-none focus:border-bp-plommon focus:ring-1 focus:ring-bp-plommon"
            />
          </div>
        </details>

        <div className="flex items-end gap-2">
          <textarea
            ref={faltRef}
            value={fraga}
            onChange={(e) => setFraga(e.target.value)}
            onKeyDown={(e) => {
              // Enter skickar, skift+enter ger ny rad. Frågorna är oftast
              // en mening — att behöva sikta på en knapp varje gång är
              // onödigt friktion på telefon.
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void skicka(fraga);
              }
            }}
            rows={2}
            placeholder="Fråga om protokoll, styrdokument eller lagtext…"
            className="max-h-40 min-h-[3rem] flex-1 resize-y rounded-lg border border-neutral-300 px-3 py-2.5 text-base outline-none focus:border-bp-plommon focus:ring-1 focus:ring-bp-plommon"
          />

          <button
            type="submit"
            disabled={skickar || !fraga.trim()}
            className="rounded-lg bg-bp-plommon px-4 py-3 text-base font-medium text-white transition hover:bg-bp-plommon-mork disabled:opacity-50"
          >
            {skickar ? "…" : "Fråga"}
          </button>
        </div>
      </form>
    </div>
  );
}

function Tomvy() {
  return (
    <div className="rounded-xl border border-dashed border-bp-mauve-ljus p-5">
      <p className="text-bp-svart">
        Ställ en fråga om partiets dokument, kommunens styrdokument och
        protokoll eller relevant lagstiftning.
      </p>
      <p className="mt-2 text-sm text-neutral-600">
        Varje svar bygger på utdrag ur arkivet och visar sina källor. Finns
        inget stöd i underlaget säger verktyget det, i stället för att gissa.
      </p>
    </div>
  );
}
