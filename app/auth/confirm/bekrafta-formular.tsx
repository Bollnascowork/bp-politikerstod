"use client";

import Link from "next/link";
import { useActionState } from "react";

import { bekraftaInloggning, type BekraftaStatus } from "./actions";

const START: BekraftaStatus = { status: "vantar" };

export function BekraftaFormular({
  tokenHash,
  typ,
}: {
  tokenHash: string;
  typ: string;
}) {
  const [status, formAction, pending] = useActionState(
    bekraftaInloggning,
    START,
  );

  if (status.status === "fel") {
    return (
      <div className="space-y-4">
        <p className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          {status.meddelande}
        </p>
        <Link
          href="/login"
          className="inline-block rounded-lg bg-bp-plommon px-4 py-2.5 text-base font-medium text-white transition hover:bg-bp-plommon-mork"
        >
          Begär ny länk
        </Link>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="token_hash" value={tokenHash} />
      <input type="hidden" name="type" value={typ} />

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-lg bg-bp-plommon px-4 py-3 text-base font-medium text-white transition hover:bg-bp-plommon-mork disabled:opacity-60"
      >
        {pending ? "Loggar in…" : "Logga in"}
      </button>
    </form>
  );
}
