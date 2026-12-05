import type { Metadata } from "next";
import Link from "next/link";

import { BekraftaFormular } from "./bekrafta-formular";

export const metadata: Metadata = {
  title: "Bekräfta inloggning — BP Politikerstöd",
  robots: { index: false, follow: false },
};

/**
 * Bekräftelsesteget för magic link.
 *
 * Den här sidan får ALDRIG lösa in inloggningstoken när den renderas.
 * Microsoft 365 Safe Links, virusskannrar och länkförhandsvisningar
 * hämtar alla länkar i inkommande mejl med GET. Sker inlösen vid GET är
 * token förbrukad innan mottagaren ens öppnat mejlet, och inloggningen
 * misslyckas med "länken har redan använts".
 *
 * Därför: rendera bara en knapp. Inlösen sker i server action:en, som
 * bara kan nås via POST.
 */
function lasParam(
  varde: string | string[] | undefined,
): string | undefined {
  return Array.isArray(varde) ? varde[0] : varde;
}

export default async function BekraftaSida({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const tokenHash = lasParam(params.token_hash);
  const typ = lasParam(params.type) ?? "email";
  const fel = lasParam(params.error_description) ?? lasParam(params.error);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-5 py-10">
      <div className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight text-bp-svart">
          Bekräfta inloggning
        </h1>
        <p className="mt-1 text-neutral-600">BP Politikerstöd</p>
      </div>

      {fel ? (
        <div className="space-y-4">
          <p className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">
            {fel}
          </p>
          <Link
            href="/login"
            className="inline-block rounded-lg bg-bp-plommon px-4 py-2.5 text-base font-medium text-white transition hover:bg-bp-plommon-mork"
          >
            Begär ny länk
          </Link>
        </div>
      ) : !tokenHash ? (
        <div className="space-y-4">
          <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            Den här sidan nås via länken i inloggningsmejlet. Länken i din
            adressrad saknar inloggningstoken.
          </p>
          <Link
            href="/login"
            className="inline-block rounded-lg bg-bp-plommon px-4 py-2.5 text-base font-medium text-white transition hover:bg-bp-plommon-mork"
          >
            Till inloggningen
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-neutral-700">
            Klicka för att slutföra inloggningen.
          </p>
          <BekraftaFormular tokenHash={tokenHash} typ={typ} />
          <p className="text-sm text-neutral-600">
            Extrasteget gör att inloggningslänken inte förbrukas av
            e-postsystemets automatiska länkkontroll.
          </p>
        </div>
      )}
    </main>
  );
}
