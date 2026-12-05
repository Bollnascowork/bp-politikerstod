"use client";

import Link from "next/link";
import { useState, useTransition } from "react";

import { lamnaInQuiz, svaraPaFraga, type Fragesvar, type Quizresultat } from "../actions";

type Fraga = { fraga: string; alternativ: string[] };
type Ratting = Extract<Fragesvar, { status: "ok" }>;

/**
 * Quizet: en fråga i taget, rättning och förklaring direkt efter varje
 * svar, resultat på slutet. All rättning sker på servern.
 */
export function Quiz({
  slug,
  fragor,
  tidigarePoang,
}: {
  slug: string;
  fragor: Fraga[];
  tidigarePoang: number | null;
}) {
  const [startat, setStartat] = useState(false);
  const [index, setIndex] = useState(0);
  const [svar, setSvar] = useState<number[]>([]);
  const [ratting, setRatting] = useState<Ratting | null>(null);
  const [resultat, setResultat] = useState<Quizresultat | null>(null);
  const [fel, setFel] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function borja() {
    setStartat(true);
    setIndex(0);
    setSvar([]);
    setRatting(null);
    setResultat(null);
    setFel(null);
  }

  function valj(val: number) {
    if (ratting || pending) return;
    setFel(null);
    startTransition(async () => {
      const svaret = await svaraPaFraga(slug, index, val);
      if (svaret.status === "fel") {
        setFel(svaret.meddelande);
        return;
      }
      setSvar((s) => [...s, val]);
      setRatting(svaret);
    });
  }

  function nasta() {
    if (index < fragor.length - 1) {
      setIndex(index + 1);
      setRatting(null);
      return;
    }
    startTransition(async () => {
      const r = await lamnaInQuiz(slug, svar);
      if (r.status === "fel") setFel(r.meddelande);
      else setResultat(r);
    });
  }

  if (!startat) {
    return (
      <div className="space-y-3">
        {tidigarePoang !== null && (
          <p className="text-sm text-neutral-700">Ditt bästa resultat hittills: {tidigarePoang} %.</p>
        )}
        <button
          type="button"
          onClick={borja}
          className="rounded-lg bg-bp-plommon px-4 py-2.5 text-base font-medium text-white transition hover:bg-bp-plommon-mork"
        >
          {tidigarePoang === null ? "Starta quizet" : "Gör quizet igen"}
        </button>
      </div>
    );
  }

  if (resultat?.status === "ok") {
    return (
      <div className="space-y-4" aria-live="polite">
        <p className="text-lg font-semibold text-bp-svart">Du fick {resultat.poang} % rätt.</p>
        {resultat.godkand ? (
          <p className="rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-emerald-900">
            Godkänt. Modulen är klar.
          </p>
        ) : (
          <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-900">
            Inte godkänt den här gången. Läs igenom modulen igen och gör om quizet.
          </p>
        )}
        {resultat.nyttKorkort && (
          <p className="rounded-xl border-2 border-bp-plommon bg-bp-dis/60 p-4 font-semibold text-bp-plommon">
            Grattis! Du har klarat alla moduler och fått BP-körkortet.
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          {!resultat.godkand && (
            <button
              type="button"
              onClick={borja}
              className="rounded-lg bg-bp-plommon px-4 py-2.5 text-base font-medium text-white transition hover:bg-bp-plommon-mork"
            >
              Gör om quizet
            </button>
          )}
          <Link
            href="/utbildning"
            className="rounded-lg border border-neutral-300 px-4 py-2.5 text-base font-medium text-neutral-700 transition hover:bg-neutral-100"
          >
            Till alla moduler
          </Link>
        </div>
      </div>
    );
  }

  const aktuell = fragor[index];

  return (
    <div className="space-y-4">
      <fieldset>
        <legend className="text-base font-semibold text-bp-svart">
          <span className="mb-1 block text-sm font-normal text-neutral-600">
            Fråga {index + 1} av {fragor.length}
          </span>
          {aktuell.fraga}
        </legend>

        <div className="mt-3 space-y-2">
          {aktuell.alternativ.map((alt, i) => {
            const valt = ratting && svar[index] === i;
            const rattAlternativ = ratting && ratting.rattSvar === i;
            const klass = !ratting
              ? "border-neutral-300 hover:border-bp-mauve hover:bg-bp-dis/40"
              : rattAlternativ
                ? "border-emerald-500 bg-emerald-50"
                : valt
                  ? "border-red-400 bg-red-50"
                  : "border-neutral-200 opacity-70";
            return (
              <button
                key={i}
                type="button"
                onClick={() => valj(i)}
                disabled={Boolean(ratting) || pending}
                aria-pressed={Boolean(valt)}
                className={`block w-full rounded-lg border px-4 py-3 text-left text-base text-bp-svart transition ${klass}`}
              >
                {alt}
                {ratting && rattAlternativ && <span className="sr-only"> (rätt svar)</span>}
              </button>
            );
          })}
        </div>
      </fieldset>

      <div aria-live="polite">
        {ratting && (
          <div
            className={`rounded-lg border p-3 ${
              ratting.ratt ? "border-emerald-300 bg-emerald-50 text-emerald-900" : "border-red-300 bg-red-50 text-red-900"
            }`}
          >
            <p className="font-semibold">{ratting.ratt ? "Rätt!" : "Inte riktigt."}</p>
            <p className="mt-1">{ratting.forklaring}</p>
          </div>
        )}
        {fel && (
          <p className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">{fel}</p>
        )}
      </div>

      {ratting && (
        <button
          type="button"
          onClick={nasta}
          disabled={pending}
          className="rounded-lg bg-bp-plommon px-4 py-2.5 text-base font-medium text-white transition hover:bg-bp-plommon-mork disabled:opacity-60"
        >
          {index < fragor.length - 1 ? "Nästa fråga" : pending ? "Rättar…" : "Se resultat"}
        </button>
      )}
    </div>
  );
}
