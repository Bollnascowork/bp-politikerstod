import type { Metadata } from "next";

import { kravRoll } from "@/lib/auth";
import { datum, datumTid } from "@/lib/format";
import { skapaServerklient } from "@/lib/supabase/server";
import {
  DOKUMENTTYP_ETIKETT,
  SEKRETESS_ETIKETT,
  type Dokument,
  type Dokumenttyp,
  type IngestJobb,
  type JobStatus,
} from "@/lib/types";

import { koaOmJobb } from "./actions";
import { KoKnapp } from "./ko-knapp";
import { UppladdningFormular } from "./uppladdning-formular";

export const metadata: Metadata = {
  title: "Dokument — BP Politikerstöd",
};

// Bearbetning av en tjock kallelse tar tid — textextraktion och
// embeddings ryms inte i standardgränsen.
export const maxDuration = 300;

const JOBB_ETIKETT: Record<JobStatus, string> = {
  koad: "Köad",
  pagar: "Bearbetas",
  klar: "Klar",
  fel: "Fel",
};

const JOBB_KLASS: Record<JobStatus, string> = {
  koad: "bg-neutral-100 text-neutral-700",
  pagar: "bg-blue-100 text-blue-800",
  klar: "bg-emerald-100 text-emerald-800",
  fel: "bg-red-100 text-red-800",
};

export default async function AdminDokument() {
  await kravRoll("admin");
  const supabase = await skapaServerklient();

  const { data: dokument } = await supabase
    .from("documents")
    .select("*")
    .order("skapad", { ascending: false })
    .limit(50);

  const lista: Dokument[] = dokument ?? [];

  // Hämtas separat i stället för som nästlad select — de handskrivna
  // typerna deklarerar inga relationer, och en extra fråga är billigare
  // än att underhålla dem.
  const { data: jobb } = await supabase
    .from("ingest_jobs")
    .select("*")
    .in("document_id", lista.length > 0 ? lista.map((d) => d.id) : ["-"]);

  const jobbPerDokument = new Map<string, IngestJobb>();
  for (const j of jobb ?? []) {
    const befintligt = jobbPerDokument.get(j.document_id);
    if (!befintligt || j.skapad > befintligt.skapad) {
      jobbPerDokument.set(j.document_id, j);
    }
  }

  return (
    <div className="space-y-10">
      <section>
        <h1 className="text-2xl font-semibold tracking-tight text-bp-svart">
          Dokument
        </h1>
        <p className="mt-1 text-neutral-600">
          Ladda upp partiets egna dokument, kommunens handlingar och
          rättskällor. Texten extraheras och indexeras i nästa steg.
        </p>
      </section>

      <section className="rounded-xl border border-bp-dis p-4 sm:p-6">
        <h2 className="mb-5 text-lg font-semibold text-bp-svart">
          Nytt dokument
        </h2>
        <UppladdningFormular />
      </section>

      <section className="rounded-xl border border-bp-dis p-4">
        <h2 className="mb-3 text-lg font-semibold text-bp-svart">
          Bearbetning
        </h2>
        <KoKnapp
          antalKoade={
            [...jobbPerDokument.values()].filter((j) => j.status === "koad")
              .length
          }
        />
        <p className="mt-3 text-sm text-neutral-600">
          Textextraktion, chunkning och embeddings körs i kön, inte vid
          uppladdningen. Kön kan också köras automatiskt via <code>/api/ingest</code>.
        </p>
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold text-bp-svart">
          Uppladdade dokument
        </h2>

        {lista.length === 0 ? (
          <p className="rounded-xl border border-dashed border-neutral-300 p-6 text-center text-neutral-600">
            Inga dokument uppladdade än.
          </p>
        ) : (
          <ul className="divide-y divide-neutral-200 rounded-xl border border-bp-dis">
            {lista.map((d) => {
              const j = jobbPerDokument.get(d.id);
              return (
                <li key={d.id} className="p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium text-bp-svart">{d.titel}</p>
                      <p className="mt-0.5 text-sm text-neutral-600">
                        {[
                          DOKUMENTTYP_ETIKETT[d.dokumenttyp as Dokumenttyp] ??
                            d.dokumenttyp,
                          d.organ,
                          d.motesdatum ? datum(d.motesdatum) : null,
                          `${SEKRETESS_ETIKETT[d.sekretessniva]}`,
                          d.sidantal ? `${d.sidantal} sidor` : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>

                    {j ? (
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${JOBB_KLASS[j.status]}`}
                      >
                        {JOBB_ETIKETT[j.status]}
                        {j.status === "fel" && j.forsok > 0
                          ? ` (${j.forsok} försök)`
                          : ""}
                      </span>
                    ) : null}
                  </div>

                  {d.giltig_till ? (
                    <p className="mt-1 text-sm text-neutral-600">
                      Giltig till {datum(d.giltig_till)}
                    </p>
                  ) : null}

                  {j?.fel ? (
                    <div className="mt-2 rounded-lg bg-red-50 p-2 text-sm text-red-900">
                      <p>{j.fel}</p>
                      {j.status === "fel" ? (
                        <form action={koaOmJobb} className="mt-2">
                          <input type="hidden" name="jobb_id" value={j.id} />
                          <button
                            type="submit"
                            className="rounded-md border border-red-300 bg-white px-3 py-1.5 font-medium text-red-900 transition hover:bg-red-100"
                          >
                            Köa om
                          </button>
                        </form>
                      ) : null}
                    </div>
                  ) : null}

                  <p className="mt-1 text-xs text-neutral-500">
                    Uppladdad {datumTid(d.skapad)}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
