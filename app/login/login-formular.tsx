"use client";

import { useActionState } from "react";

import { skickaMagiclink, type LoginStatus } from "./actions";

const START: LoginStatus = { status: "vantar" };

export function LoginFormular({ nasta }: { nasta: string | null }) {
  const [status, formAction, pending] = useActionState(skickaMagiclink, START);

  if (status.status === "skickat") {
    return (
      <div className="space-y-4">
        <div className="rounded-lg border border-emerald-300 bg-emerald-50 p-4 text-emerald-900">
          <p className="font-medium">Kolla din e-post</p>
          <p className="mt-1 text-sm">
            Finns <span className="font-medium">{status.epost}</span> som konto
            har vi skickat en inloggningslänk dit. Länken gäller i en timme.
          </p>
        </div>
        <p className="text-sm text-neutral-600">
          I mejlet finns en knapp du behöver klicka på för att slutföra
          inloggningen. Det steget är med flit — det gör att länken inte
          förbrukas av e-postsystemets automatiska säkerhetskontroll.
        </p>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-4">
      {nasta ? <input type="hidden" name="nasta" value={nasta} /> : null}

      <div>
        <label
          htmlFor="epost"
          className="block text-sm font-medium text-neutral-700"
        >
          E-postadress
        </label>
        <input
          id="epost"
          name="epost"
          type="email"
          autoComplete="email"
          required
          autoFocus
          placeholder="fornamn.efternamn@example.se"
          className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2.5 text-base outline-none focus:border-bp-plommon focus:ring-1 focus:ring-bp-plommon"
        />
      </div>

      {status.status === "fel" ? (
        <p className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          {status.meddelande}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-lg bg-bp-plommon px-4 py-2.5 text-base font-medium text-white transition hover:bg-bp-plommon-mork disabled:opacity-60"
      >
        {pending ? "Skickar…" : "Skicka inloggningslänk"}
      </button>

      <p className="text-sm text-neutral-600">
        Verktyget är internt för Bollnäspartiets förtroendevalda. Konton läggs
        upp av administratören — det går inte att registrera sig själv.
      </p>
    </form>
  );
}
