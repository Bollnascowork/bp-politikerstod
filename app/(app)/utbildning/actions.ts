"use server";

import { revalidatePath } from "next/cache";

import { kravInloggad } from "@/lib/auth";
import { skapaAdminklient } from "@/lib/supabase/admin";
import { skapaServerklient } from "@/lib/supabase/server";
import type { PubliceringTyp } from "@/lib/types";
import { hittaModul, MODULINFO } from "@/lib/utbildning/moduler";
import { arGodkand, harKlaratKorkort, raknaPoang } from "@/lib/utbildning/regler";

/*
 * Framsteg och körkort skrivs med service role (0003_utbildning.sql har
 * inga skrivpolicyer för dem). Det är medvetet: quizet rättas här, på
 * servern, och bara resultatet av den rättningen får sparas. Fick
 * användaren skriva själv kunde vem som helst ge sig själv godkänt med
 * ett direktanrop mot databasen.
 *
 * Varje action börjar med kravInloggad() och hittaModul(), så att en
 * avaktiverad användare eller ett utkast aldrig kan ge framsteg.
 */

function nu(): string {
  return new Date().toISOString();
}

/** Registrerar att modulen öppnats. Skriver bara första gången. */
export async function registreraLast(slug: string): Promise<void> {
  const { profil } = await kravInloggad();
  if (!hittaModul(profil, slug)) return;

  const { error } = await skapaAdminklient()
    .from("utbildning_framsteg")
    .upsert(
      { profile_id: profil.id, modul_slug: slug, last_at: nu() },
      { onConflict: "profile_id,modul_slug", ignoreDuplicates: true },
    );

  if (error) console.error("[utbildning] registreraLast:", error.message);
}

export type Fragesvar =
  | { status: "ok"; ratt: boolean; rattSvar: number; forklaring: string }
  | { status: "fel"; meddelande: string };

/** Rättar en enskild fråga, så att förklaringen kan visas direkt. Sparar inget. */
export async function svaraPaFraga(
  slug: string,
  fragenummer: number,
  val: number,
): Promise<Fragesvar> {
  const { profil } = await kravInloggad();
  const modul = hittaModul(profil, slug);
  const fraga = modul?.quiz[fragenummer];

  if (!fraga || !Number.isInteger(val) || val < 0 || val >= fraga.alternativ.length) {
    return { status: "fel", meddelande: "Frågan finns inte. Ladda om sidan och försök igen." };
  }

  return {
    status: "ok",
    ratt: val === fraga.ratt,
    rattSvar: fraga.ratt,
    forklaring: fraga.forklaring,
  };
}

export type Quizresultat =
  | { status: "ok"; poang: number; godkand: boolean; nyttKorkort: boolean }
  | { status: "fel"; meddelande: string };

/** Rättar hela quizet igen på servern och sparar bästa resultatet. */
export async function lamnaInQuiz(slug: string, svar: number[]): Promise<Quizresultat> {
  const { profil } = await kravInloggad();
  const modul = hittaModul(profil, slug);

  if (!modul || modul.avslut !== "quiz" || modul.quiz.length === 0) {
    return { status: "fel", meddelande: "Modulen har inget quiz." };
  }
  if (
    !Array.isArray(svar) ||
    svar.length !== modul.quiz.length ||
    svar.some((s) => !Number.isInteger(s))
  ) {
    return { status: "fel", meddelande: "Svaren kom inte fram. Gör om quizet." };
  }

  const poang = raknaPoang(modul.quiz, svar);
  const godkand = arGodkand(poang);
  const admin = skapaAdminklient();

  const { data: tidigare } = await admin
    .from("utbildning_framsteg")
    .select("last_at, quiz_poang, klar_at")
    .eq("profile_id", profil.id)
    .eq("modul_slug", slug)
    .maybeSingle();

  const { error } = await admin.from("utbildning_framsteg").upsert(
    {
      profile_id: profil.id,
      modul_slug: slug,
      last_at: tidigare?.last_at ?? nu(),
      // Bästa resultatet sparas. Ett sämre omförsök tar inte bort ett godkänt.
      quiz_poang: Math.max(poang, tidigare?.quiz_poang ?? 0),
      klar_at: tidigare?.klar_at ?? (godkand ? nu() : null),
      uppdaterad: nu(),
    },
    { onConflict: "profile_id,modul_slug" },
  );

  if (error) {
    console.error("[utbildning] lamnaInQuiz:", error.message);
    return { status: "fel", meddelande: "Resultatet kunde inte sparas. Försök igen." };
  }

  const nyttKorkort = godkand ? await delaUtKorkort(profil.id) : false;
  revalidatePath("/utbildning");
  return { status: "ok", poang, godkand, nyttKorkort };
}

export type PubliceringStatus =
  | { status: "vantar" }
  | { status: "klar"; nyttKorkort: boolean }
  | { status: "fel"; meddelande: string };

const TYPER: readonly PubliceringTyp[] = ["inlagg", "insandare", "debattartikel", "intervju", "annat"];

/**
 * Loggar en publicering (modul 7). Publiceringen skrivs med användarens
 * egen klient, under RLS. Modulen markeras klar med service role.
 */
export async function loggaPublicering(
  _tidigare: PubliceringStatus,
  formData: FormData,
): Promise<PubliceringStatus> {
  const { profil } = await kravInloggad();

  const typ = String(formData.get("typ") ?? "") as PubliceringTyp;
  const kanal = String(formData.get("kanal") ?? "").trim();
  const url = String(formData.get("url") ?? "").trim();
  const slug = String(formData.get("modul") ?? "");

  if (!TYPER.includes(typ)) return { status: "fel", meddelande: "Välj vad du har publicerat." };
  if (!kanal || kanal.length > 100) return { status: "fel", meddelande: "Ange var det publicerades, till exempel Facebook eller Ljusnan." };
  if (url && (!/^https?:\/\//.test(url) || url.length > 2000)) {
    return { status: "fel", meddelande: "Länken ska börja med https://" };
  }

  const supabase = await skapaServerklient();
  const { error } = await supabase.from("publiceringar").insert({
    profile_id: profil.id,
    typ,
    kanal,
    url: url || null,
  });

  if (error) {
    console.error("[utbildning] loggaPublicering:", error.message);
    return { status: "fel", meddelande: "Publiceringen kunde inte sparas. Försök igen." };
  }

  const modul = hittaModul(profil, slug);
  let nyttKorkort = false;

  if (modul?.avslut === "publicering") {
    const { data: tidigare } = await skapaAdminklient()
      .from("utbildning_framsteg")
      .select("last_at, klar_at")
      .eq("profile_id", profil.id)
      .eq("modul_slug", slug)
      .maybeSingle();

    const { error: framstegsfel } = await skapaAdminklient().from("utbildning_framsteg").upsert(
      {
        profile_id: profil.id,
        modul_slug: slug,
        last_at: tidigare?.last_at ?? nu(),
        klar_at: tidigare?.klar_at ?? nu(),
        uppdaterad: nu(),
      },
      { onConflict: "profile_id,modul_slug" },
    );
    if (framstegsfel) console.error("[utbildning] modul 7 klar:", framstegsfel.message);

    nyttKorkort = await delaUtKorkort(profil.id);
  }

  revalidatePath("/utbildning");
  return { status: "klar", nyttKorkort };
}

/**
 * Delar ut körkortet om alla obligatoriska moduler är klara. Returnerar
 * true bara när körkortet delas ut just nu, inte om det fanns sedan förut.
 */
async function delaUtKorkort(profileId: string): Promise<boolean> {
  const admin = skapaAdminklient();

  const { data: framsteg } = await admin
    .from("utbildning_framsteg")
    .select("modul_slug, last_at, quiz_poang, klar_at")
    .eq("profile_id", profileId);

  if (!harKlaratKorkort(MODULINFO, framsteg ?? [])) return false;

  const { data, error } = await admin
    .from("korkort")
    .upsert({ profile_id: profileId }, { onConflict: "profile_id", ignoreDuplicates: true })
    .select("profile_id");

  if (error) {
    console.error("[utbildning] körkort:", error.message);
    return false;
  }
  return (data ?? []).length > 0;
}
