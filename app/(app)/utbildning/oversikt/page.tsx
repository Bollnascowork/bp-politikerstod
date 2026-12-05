import type { Metadata } from "next";
import Link from "next/link";

import { kravRoll } from "@/lib/auth";
import { datumLangt } from "@/lib/format";
import { skapaServerklient } from "@/lib/supabase/server";
import { MODULER } from "@/lib/utbildning/moduler";
import { modulstatus, STATUS_ETIKETT, type Framsteg, type Modulstatus } from "@/lib/utbildning/regler";
import { ROLL_ETIKETT } from "@/lib/types";

export const metadata: Metadata = {
  title: "Utbildningsöversikt — BP Politikerstöd",
};

const SYMBOL: Record<Modulstatus, { tecken: string; klass: string }> = {
  klar: { tecken: "✓", klass: "bg-emerald-100 text-emerald-800" },
  last: { tecken: "…", klass: "bg-amber-100 text-amber-900" },
  ej_paborjad: { tecken: "–", klass: "bg-neutral-100 text-neutral-500" },
};

type Props = { searchParams: Promise<{ filter?: string }> };

/**
 * Framstegsöversikt (kravspec-portal §5): status per person och modul,
 * med filtret "ej klart". Läsningen går genom RLS: kan_redigera() får se
 * allas framsteg och profiler.
 */
export default async function Oversikt({ searchParams }: Props) {
  await kravRoll("admin", "gruppledare");
  const { filter } = await searchParams;
  const baraEjKlara = filter === "ej-klart";

  const supabase = await skapaServerklient();
  const [{ data: profiler }, { data: framsteg }, { data: korkort }] = await Promise.all([
    supabase.from("profiles").select("id, namn, roll").eq("aktiv", true).order("namn"),
    supabase.from("utbildning_framsteg").select("profile_id, modul_slug, last_at, quiz_poang, klar_at"),
    supabase.from("korkort").select("profile_id, klart_at"),
  ]);

  // Översikten gäller körkortet. Fördjupning och utkast hålls utanför.
  const moduler = MODULER.filter((m) => !m.fordjupning);

  const perPerson = new Map<string, Map<string, Framsteg>>();
  for (const f of framsteg ?? []) {
    if (!perPerson.has(f.profile_id)) perPerson.set(f.profile_id, new Map());
    perPerson.get(f.profile_id)!.set(f.modul_slug, f);
  }
  const korkortPerPerson = new Map((korkort ?? []).map((k) => [k.profile_id, k.klart_at]));

  const rader = (profiler ?? []).filter((p) => !baraEjKlara || !korkortPerPerson.has(p.id));
  const antalKorkort = (profiler ?? []).filter((p) => korkortPerPerson.has(p.id)).length;

  return (
    <div className="space-y-6">
      <nav aria-label="Brödsmulor">
        <Link href="/utbildning" className="text-sm font-medium text-bp-plommon underline underline-offset-2">
          ← Utbildning
        </Link>
      </nav>

      <section>
        <h1 className="text-2xl font-semibold tracking-tight text-bp-svart">Allas framsteg</h1>
        <p className="mt-1 text-neutral-600">
          {antalKorkort} av {profiler?.length ?? 0} aktiva har körkortet.
        </p>
      </section>

      <div className="flex gap-2 text-sm">
        <Link
          href="/utbildning/oversikt"
          aria-current={!baraEjKlara ? "page" : undefined}
          className={`rounded-full px-3 py-1.5 font-medium ${!baraEjKlara ? "bg-bp-plommon text-white" : "border border-neutral-300 text-neutral-700"}`}
        >
          Alla
        </Link>
        <Link
          href="/utbildning/oversikt?filter=ej-klart"
          aria-current={baraEjKlara ? "page" : undefined}
          className={`rounded-full px-3 py-1.5 font-medium ${baraEjKlara ? "bg-bp-plommon text-white" : "border border-neutral-300 text-neutral-700"}`}
        >
          Ej klart
        </Link>
      </div>

      <div className="overflow-x-auto rounded-xl border border-bp-dis">
        <table className="w-full min-w-max text-sm">
          <caption className="sr-only">Status per person och modul</caption>
          <thead className="bg-bp-dis/50 text-left">
            <tr>
              <th scope="col" className="sticky left-0 bg-bp-dis px-3 py-2 font-semibold">Namn</th>
              {moduler.map((m) => (
                <th key={m.slug} scope="col" className="px-2 py-2 text-center font-semibold" title={m.titel}>
                  {m.ordning}
                  {m.utkast && <span className="sr-only"> (utkast)</span>}
                </th>
              ))}
              <th scope="col" className="px-3 py-2 font-semibold">Körkort</th>
            </tr>
          </thead>
          <tbody>
            {rader.map((p) => {
              const egna = perPerson.get(p.id);
              const korkortDatum = korkortPerPerson.get(p.id);
              return (
                <tr key={p.id} className="border-t border-bp-dis">
                  <th scope="row" className="sticky left-0 bg-white px-3 py-2 text-left font-medium">
                    {p.namn}
                    <span className="block text-xs font-normal text-neutral-500">{ROLL_ETIKETT[p.roll]}</span>
                  </th>
                  {moduler.map((m) => {
                    const f = egna?.get(m.slug);
                    const status = modulstatus(f);
                    const { tecken, klass } = SYMBOL[status];
                    const beskrivning = `${m.titel}: ${STATUS_ETIKETT[status]}${f?.quiz_poang != null ? `, ${f.quiz_poang} %` : ""}`;
                    return (
                      <td key={m.slug} className="px-2 py-2 text-center">
                        <span className={`inline-flex size-7 items-center justify-center rounded-full ${klass}`} title={beskrivning}>
                          <span aria-hidden="true">{tecken}</span>
                          <span className="sr-only">{beskrivning}</span>
                        </span>
                      </td>
                    );
                  })}
                  <td className="px-3 py-2 whitespace-nowrap">
                    {korkortDatum ? datumLangt(korkortDatum) : <span className="text-neutral-500">Inte än</span>}
                  </td>
                </tr>
              );
            })}
            {rader.length === 0 && (
              <tr>
                <td colSpan={moduler.length + 2} className="px-3 py-6 text-center text-neutral-600">
                  {baraEjKlara ? "Alla har körkortet." : "Inga aktiva användare."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <ol className="grid gap-1 text-sm text-neutral-600 sm:grid-cols-2">
        {moduler.map((m) => (
          <li key={m.slug}>
            <span className="font-medium text-bp-svart">{m.ordning}.</span> {m.titel}
            {m.utkast && <span className="text-amber-800"> (utkast)</span>}
          </li>
        ))}
      </ol>
    </div>
  );
}
