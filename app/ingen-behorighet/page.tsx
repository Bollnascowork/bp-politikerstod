import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { loggaUt } from "@/app/auth/actions";
import { hamtaAnvandare } from "@/lib/auth";
import { ROLL_ETIKETT } from "@/lib/types";

export const metadata: Metadata = {
  title: "Ingen behörighet — BP Politikerstöd",
};

/**
 * Ligger medvetet utanför ruttgruppen (app) — den layouten anropar
 * `kravInloggad()`, som redirectar hit. Låg sidan under den skulle
 * redirecten gå i cirkel.
 */
export default async function IngenBehorighet({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const anvandare = await hamtaAnvandare();
  if (!anvandare) redirect("/login");

  const params = await searchParams;
  const orsak = Array.isArray(params.orsak) ? params.orsak[0] : params.orsak;

  const { user, profil } = anvandare;
  const felRoll = orsak === "roll";

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-5 py-10">
      <h1 className="text-2xl font-semibold tracking-tight text-bp-svart">
        {felRoll ? "Sidan kräver en annan behörighet" : "Kontot är inte aktiverat"}
      </h1>

      {felRoll ? (
        <p className="mt-3 text-neutral-700">
          Du är inloggad som {profil?.namn} (
          {profil ? ROLL_ETIKETT[profil.roll] : "okänd roll"}), men sidan kräver
          en högre behörighet.
        </p>
      ) : (
        <p className="mt-3 text-neutral-700">
          Du är inloggad som{" "}
          <span className="font-medium">{user.email}</span>, men kontot är inte
          aktiverat i verktyget. Kontakta administratören, så läggs du upp med
          rätt roll och nämnder.
        </p>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-3">
        {felRoll ? (
          <Link
            href="/"
            className="rounded-lg bg-bp-plommon px-4 py-2.5 text-base font-medium text-white transition hover:bg-bp-plommon-mork"
          >
            Till startsidan
          </Link>
        ) : null}

        <form action={loggaUt}>
          <button
            type="submit"
            className="rounded-lg border border-neutral-300 px-4 py-2.5 text-base font-medium text-neutral-700 transition hover:bg-neutral-100"
          >
            Logga ut
          </button>
        </form>
      </div>
    </main>
  );
}
