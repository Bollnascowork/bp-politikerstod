"use server";

import { cookies } from "next/headers";

import { NASTA_COOKIE } from "@/lib/auth";
import { skapaServerklient } from "@/lib/supabase/server";
import { appUrl, sakerNasta } from "@/lib/url";

export type LoginStatus =
  | { status: "vantar" }
  | { status: "skickat"; epost: string }
  | { status: "fel"; meddelande: string };

export async function skickaMagiclink(
  _tidigare: LoginStatus,
  formData: FormData,
): Promise<LoginStatus> {
  const epost = String(formData.get("epost") ?? "")
    .trim()
    .toLowerCase();
  const nasta = sakerNasta(String(formData.get("nasta") ?? "") || null);

  if (!epost || !epost.includes("@")) {
    return { status: "fel", meddelande: "Ange en giltig e-postadress." };
  }

  const supabase = await skapaServerklient();
  const bas = await appUrl();

  const { error } = await supabase.auth.signInWithOtp({
    email: epost,
    options: {
      // Ingen öppen registrering — bara inbjudna konton (kravspec 7).
      shouldCreateUser: false,
      emailRedirectTo: `${bas}/auth/confirm`,
    },
  });

  if (error) {
    console.error("[login] signInWithOtp misslyckades:", error.status, error.message);

    if (error.status === 429) {
      return {
        status: "fel",
        meddelande:
          "För många försök. Vänta en stund innan du begär en ny länk.",
      };
    }

    // Nätverksfel och serverfel har inget med adressen att göra, och ska
    // inte döljas bakom "kolla din e-post" — då letar man efter ett mejl
    // som aldrig skickades. Felkonfigurerad Supabase-URL ger just det här.
    if (!error.status || error.status >= 500) {
      return {
        status: "fel",
        meddelande:
          "Inloggningstjänsten svarar inte. Det är ett tekniskt fel, inte något du gjort. Försök igen om en stund.",
      };
    }

    // Övriga fel (okänd adress, avstängd registrering) svarar vi neutralt
    // på. Annars går det att kartlägga vilka adresser som finns — och
    // partitillhörighet är känslig personuppgift enligt art. 9 GDPR.
  }

  if (nasta) {
    const cookieStore = await cookies();
    cookieStore.set(NASTA_COOKIE, nasta, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 30,
    });
  }

  return { status: "skickat", epost };
}
