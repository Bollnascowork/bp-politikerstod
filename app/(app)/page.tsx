import Link from "next/link";

import { kravInloggad, nivaerForRoll } from "@/lib/auth";
import { ROLL_ETIKETT, SEKRETESS_ETIKETT } from "@/lib/types";

export default async function Start() {
  const { profil } = await kravInloggad();
  const nivaer = nivaerForRoll(profil.roll);
  const organ = profil.organ ?? [];

  return (
    <div className="space-y-8">
      <section>
        <h1 className="text-2xl font-semibold tracking-tight text-bp-svart">
          Hej {profil.namn.split(" ")[0]}
        </h1>
        <p className="mt-1 text-neutral-600">
          Källbelagd tillgång till partiets dokument, kommunens styrdokument och
          protokoll samt relevant lagstiftning.
        </p>

        <Link
          href="/chatt"
          className="mt-4 inline-block rounded-lg bg-bp-plommon px-4 py-2.5 text-base font-medium text-white transition hover:bg-bp-plommon-mork"
        >
          Fråga dokumenten
        </Link>
      </section>

      <section className="rounded-xl border border-bp-dis p-4">
        <h2 className="text-sm font-semibold text-bp-svart">Din åtkomst</h2>

        <dl className="mt-3 space-y-3 text-sm">
          <div>
            <dt className="text-neutral-600">Roll</dt>
            <dd className="mt-0.5 text-bp-svart">
              {ROLL_ETIKETT[profil.roll]}
            </dd>
          </div>

          <div>
            <dt className="text-neutral-600">Sekretessnivåer du kan söka i</dt>
            <dd className="mt-1 flex flex-wrap gap-1.5">
              {nivaer.map((niva) => (
                <span
                  key={niva}
                  className="rounded-full bg-neutral-100 px-2.5 py-1 text-neutral-800"
                >
                  {SEKRETESS_ETIKETT[niva]}
                </span>
              ))}
            </dd>
          </div>

          <div>
            <dt className="text-neutral-600">Organ</dt>
            <dd className="mt-1 text-bp-svart">
              {organ.length > 0 ? (
                <span className="flex flex-wrap gap-1.5">
                  {organ.map((o) => (
                    <span
                      key={o}
                      className="rounded-full bg-neutral-100 px-2.5 py-1"
                    >
                      {o}
                    </span>
                  ))}
                </span>
              ) : (
                <span className="text-neutral-500">
                  Inga organ registrerade. Kontakta administratören om det är
                  fel.
                </span>
              )}
            </dd>
          </div>
        </dl>

        <p className="mt-4 text-sm text-neutral-600">
          Filtreringen sker i databasen, inte i gränssnittet. Dokument på nivåer
          du saknar åtkomst till dyker aldrig upp i sökresultaten.
        </p>
      </section>
    </div>
  );
}
