import type { Metadata } from "next";
import Link from "next/link";

import { kanRedigera, kravInloggad } from "@/lib/auth";
import { datumLangt } from "@/lib/format";
import { skapaServerklient } from "@/lib/supabase/server";
import { synligaModuler, type Modul } from "@/lib/utbildning/moduler";
import {
  modulstatus,
  STATUS_ETIKETT,
  type Framsteg,
  type Modulstatus,
} from "@/lib/utbildning/regler";

export const metadata: Metadata = {
  title: "Utbildning — BP Politikerstöd",
};

const STATUS_KLASS: Record<Modulstatus, string> = {
  ej_paborjad: "bg-neutral-100 text-neutral-700",
  last: "bg-amber-100 text-amber-900",
  klar: "bg-emerald-100 text-emerald-800",
};

export default async function Utbildning() {
  const { profil } = await kravInloggad();
  const supabase = await skapaServerklient();

  const [{ data: framsteg }, { data: korkort }] = await Promise.all([
    supabase
      .from("utbildning_framsteg")
      .select("modul_slug, last_at, quiz_poang, klar_at")
      .eq("profile_id", profil.id),
    supabase.from("korkort").select("klart_at").eq("profile_id", profil.id).maybeSingle(),
  ]);

  const perModul = new Map((framsteg ?? []).map((f) => [f.modul_slug, f]));
  const moduler = synligaModuler(profil);
  const korkortsmoduler = moduler.filter((m) => !m.fordjupning);
  const fordjupning = moduler.filter((m) => m.fordjupning);
  const klara = korkortsmoduler.filter((m) => perModul.get(m.slug)?.klar_at).length;

  return (
    <div className="space-y-8">
      <section>
        <h1 className="text-2xl font-semibold tracking-tight text-bp-svart">BP-körkortet</h1>
        <p className="mt-1 text-neutral-600">
          Grundutbildningen för dig som är förtroendevald för Bollnäspartiet. Läs modulerna i din
          egen takt och svara på frågorna efter varje modul.
        </p>
        {kanRedigera(profil) && (
          <Link
            href="/utbildning/oversikt"
            className="mt-3 inline-block text-sm font-medium text-bp-plommon underline underline-offset-2"
          >
            Se allas framsteg
          </Link>
        )}
      </section>

      {korkort ? (
        <section className="rounded-xl border-2 border-bp-plommon bg-bp-dis/60 p-4">
          <p className="text-lg font-semibold text-bp-plommon">Du har BP-körkortet</p>
          <p className="mt-1 text-sm text-neutral-700">Klart {datumLangt(korkort.klart_at)}.</p>
        </section>
      ) : (
        korkortsmoduler.length > 0 && (
          <section aria-label="Dina framsteg">
            <p className="text-sm text-neutral-700">
              {klara} av {korkortsmoduler.length} moduler klara
            </p>
            <div
              className="mt-2 h-2 overflow-hidden rounded-full bg-bp-dis"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={korkortsmoduler.length}
              aria-valuenow={klara}
              aria-label="Framsteg mot körkortet"
            >
              <div
                className="h-full rounded-full bg-bp-plommon"
                style={{ width: `${(klara / korkortsmoduler.length) * 100}%` }}
              />
            </div>
          </section>
        )
      )}

      {moduler.length === 0 ? (
        <p className="rounded-lg border border-bp-dis p-4 text-neutral-600">
          Modulerna håller på att skrivas. De dyker upp här när de är klara.
        </p>
      ) : (
        <>
          <Modullista moduler={korkortsmoduler} perModul={perModul} />
          {fordjupning.length > 0 && (
            <section>
              <h2 className="text-lg font-semibold text-bp-svart">Fördjupning</h2>
              <p className="mt-1 text-sm text-neutral-600">Frivilligt, utanför körkortet.</p>
              <div className="mt-3">
                <Modullista moduler={fordjupning} perModul={perModul} />
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}

function Modullista({
  moduler,
  perModul,
}: {
  moduler: Modul[];
  perModul: Map<string, Framsteg>;
}) {
  return (
    <ol className="space-y-3">
      {moduler.map((m) => {
        const status = modulstatus(perModul.get(m.slug));
        return (
          <li key={m.slug}>
            <Link
              href={`/utbildning/${m.slug}`}
              className="block rounded-xl border border-bp-dis p-4 transition hover:border-bp-mauve hover:bg-bp-dis/40"
            >
              <div className="flex items-start justify-between gap-3">
                <p className="font-semibold text-bp-svart">
                  {!m.fordjupning && m.ordning > 0 && (
                    <span className="mr-1.5 text-bp-plommon">{m.ordning}.</span>
                  )}
                  {m.titel}
                </p>
                <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_KLASS[status]}`}>
                  {STATUS_ETIKETT[status]}
                </span>
              </div>
              <p className="mt-1 text-sm text-neutral-600">{m.sammanfattning}</p>
              {m.utkast && (
                <p className="mt-2 text-xs font-medium uppercase tracking-wide text-amber-800">
                  Utkast, syns bara för admin och gruppledare
                </p>
              )}
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
