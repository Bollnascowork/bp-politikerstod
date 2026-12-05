"use client";

import { useActionState } from "react";

import { korIngestKo, type KoStatus } from "./actions";

const START: KoStatus = { status: "vantar" };

export function KoKnapp({ antalKoade }: { antalKoade: number }) {
  const [status, formAction, pending] = useActionState(korIngestKo, START);

  return (
    <form action={formAction} className="flex flex-wrap items-center gap-3">
      <button
        type="submit"
        disabled={pending}
        className="rounded-lg border border-neutral-300 px-4 py-2.5 text-base font-medium text-neutral-700 transition hover:bg-neutral-100 disabled:opacity-60"
      >
        {pending ? "Bearbetar…" : "Kör kön"}
      </button>

      <span className="text-sm text-neutral-600">
        {antalKoade === 0
          ? "Inget väntar."
          : `${antalKoade} dokument väntar på bearbetning.`}
      </span>

      {status.status === "klar" ? (
        <span className="text-sm text-emerald-800">{status.meddelande}</span>
      ) : null}

      {status.status === "fel" ? (
        <span className="text-sm text-red-800">{status.meddelande}</span>
      ) : null}
    </form>
  );
}
