import { cache } from "react";
import { redirect } from "next/navigation";
import type { User } from "@supabase/supabase-js";

import { skapaServerklient } from "@/lib/supabase/server";
import type { Profil, Sekretessniva, UserRole } from "@/lib/types";

export type Inloggad = {
  user: User;
  profil: Profil;
};

/**
 * Cookie som bär med sig vart användaren var på väg, genom hoppet ut till
 * e-posten och tillbaka. Sätts vid utskick, läses efter bekräftelse.
 */
export const NASTA_COOKIE = "bp_nasta";

/**
 * Hämtar inloggad användare och dess profilrad.
 *
 * Returnerar null om ingen är inloggad, och `profil: null` om användaren
 * finns i auth men saknar profilrad (inbjuden men inte upplagd).
 *
 * `cache` gör att layout och sida delar samma anrop inom en request.
 */
export const hamtaAnvandare = cache(
  async (): Promise<{ user: User; profil: Profil | null } | null> => {
    const supabase = await skapaServerklient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) return null;

    const { data: profil } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .maybeSingle();

    return { user, profil: profil ?? null };
  },
);

/**
 * Kräver inloggad användare med aktiv profil. Redirectar annars.
 * Använd i varje skyddad sida, server action och route handler.
 */
export async function kravInloggad(): Promise<Inloggad> {
  const resultat = await hamtaAnvandare();

  if (!resultat) redirect("/login");
  if (!resultat.profil || !resultat.profil.aktiv) redirect("/ingen-behorighet");

  return { user: resultat.user, profil: resultat.profil };
}

/** Kräver att den inloggade har någon av de angivna rollerna. */
export async function kravRoll(...roller: UserRole[]): Promise<Inloggad> {
  const inloggad = await kravInloggad();

  if (!roller.includes(inloggad.profil.roll)) {
    redirect("/ingen-behorighet?orsak=roll");
  }

  return inloggad;
}

export function arAdmin(profil: Profil): boolean {
  return profil.roll === "admin";
}

/** Speglar SQL-funktionen `kan_redigera()`: får redigera portalens innehåll. */
export function kanRedigera(profil: Profil): boolean {
  return profil.roll === "admin" || profil.roll === "gruppledare";
}

/**
 * Vilka sekretessnivåer en roll får se.
 *
 * Speglar `tillatna_nivaer()` i 0002_sakerhetsfixar.sql och används BARA
 * för att visa användaren vad den har åtkomst till. Den riktiga
 * filtreringen sker i databasen, i RLS-policyerna och i `sok_chunks`.
 * Ändras SQL:en måste den här följa med — men även om den glöms bort
 * läcker inget.
 *
 * Beslut B1 (2026-12-05): alla roller ser alla nivåer. Switchen behålls
 * så att det går att strama åt per roll igen.
 */
export function nivaerForRoll(roll: UserRole): Sekretessniva[] {
  switch (roll) {
    case "admin":
    case "gruppledare":
    case "ledamot":
    case "ersattare":
      return ["oppen", "intern", "strategi"];
  }
}
