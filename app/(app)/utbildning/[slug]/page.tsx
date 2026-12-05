import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { kravInloggad } from "@/lib/auth";
import { datumLangt } from "@/lib/format";
import { skapaServerklient } from "@/lib/supabase/server";
import { hittaModul, MODULER } from "@/lib/utbildning/moduler";
import { GODKAND_GRANS } from "@/lib/utbildning/regler";

import { PubliceringFormular } from "./publicering-formular";
import { Quiz } from "./quiz";
import { RegistreraLast } from "./registrera-last";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  // Titeln får bara läcka för publicerade moduler; utkast kan inte
  // avgöras här utan profil, så de får en neutral titel.
  const { slug } = await params;
  const modul = MODULER.find((m) => m.slug === slug && !m.utkast);
  return { title: `${modul?.titel ?? "Utbildning"} — BP Politikerstöd` };
}

export default async function Modulsida({ params }: Props) {
  const { slug } = await params;
  const { profil } = await kravInloggad();

  // Ett utkast ska se ut som en sida som inte finns för den som inte får se det.
  const modul = hittaModul(profil, slug);
  if (!modul) notFound();

  const supabase = await skapaServerklient();
  const { data: framsteg } = await supabase
    .from("utbildning_framsteg")
    .select("quiz_poang, klar_at")
    .eq("profile_id", profil.id)
    .eq("modul_slug", slug)
    .maybeSingle();

  const { Innehall } = modul;

  // Rätt svar och förklaringar stannar på servern. Klienten får bara
  // frågorna och alternativen, och rättas fråga för fråga via en action.
  const fragor = modul.quiz.map(({ fraga, alternativ }) => ({ fraga, alternativ }));

  return (
    <div className="space-y-8">
      <RegistreraLast slug={slug} />

      <nav aria-label="Brödsmulor">
        <Link href="/utbildning" className="text-sm font-medium text-bp-plommon underline underline-offset-2">
          ← Alla moduler
        </Link>
      </nav>

      <header>
        {modul.utkast && (
          <p className="mb-2 inline-block rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-900">
            Utkast, syns bara för admin och gruppledare
          </p>
        )}
        <h1 className="text-2xl font-semibold tracking-tight text-bp-svart">{modul.titel}</h1>
        <p className="mt-1 text-neutral-600">{modul.sammanfattning}</p>
        {framsteg?.klar_at && (
          <p className="mt-3 text-sm font-medium text-emerald-800">
            Klar {datumLangt(framsteg.klar_at)}
            {framsteg.quiz_poang !== null && modul.avslut === "quiz" && `, bästa resultat ${framsteg.quiz_poang} %`}
          </p>
        )}
      </header>

      <article>
        <Innehall />
      </article>

      {modul.kallor.length > 0 && (
        <p className="text-sm text-neutral-600">
          <span className="font-medium">Källor:</span> {modul.kallor.join(", ")}
        </p>
      )}

      <section className="rounded-xl border border-bp-dis p-4 sm:p-6">
        {modul.avslut === "publicering" ? (
          <>
            <h2 className="text-lg font-semibold text-bp-svart">Logga din publicering</h2>
            <div className="mt-4">
              <PubliceringFormular slug={slug} redanKlar={Boolean(framsteg?.klar_at)} />
            </div>
          </>
        ) : fragor.length > 0 ? (
          <>
            <h2 className="text-lg font-semibold text-bp-svart">Frågor</h2>
            <p className="mt-1 text-sm text-neutral-600">
              {fragor.length} frågor. Du behöver minst {GODKAND_GRANS} procent rätt. Du kan göra om
              quizet hur många gånger du vill.
            </p>
            <div className="mt-4">
              <Quiz slug={slug} fragor={fragor} tidigarePoang={framsteg?.quiz_poang ?? null} />
            </div>
          </>
        ) : (
          <p className="text-neutral-600">Frågorna till den här modulen är inte klara ännu.</p>
        )}
      </section>
    </div>
  );
}
