"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { EmailOtpType } from "@supabase/supabase-js";

import { NASTA_COOKIE } from "@/lib/auth";
import { skapaServerklient } from "@/lib/supabase/server";
import { sakerNasta } from "@/lib/url";

export type BekraftaStatus =
  | { status: "vantar" }
  | { status: "fel"; meddelande: string };

const TILLATNA_TYPER: readonly string[] = [
  "email",
  "magiclink",
  "invite",
  "recovery",
  "signup",
];

/**
 * Slutför inloggningen. Anropas bara när användaren klickat på knappen —
 * aldrig vid GET mot /auth/confirm. Det är hela poängen: Microsoft 365
 * Safe Links och liknande skannrar följer länken med GET, och hade token
 * lösts in där vore den förbrukad innan användaren hann klicka.
 */
export async function bekraftaInloggning(
  _tidigare: BekraftaStatus,
  formData: FormData,
): Promise<BekraftaStatus> {
  const tokenHash = String(formData.get("token_hash") ?? "");
  const typ = String(formData.get("type") ?? "email");

  if (!tokenHash) {
    return { status: "fel", meddelande: "Länken saknar inloggningstoken." };
  }

  if (!TILLATNA_TYPER.includes(typ)) {
    return { status: "fel", meddelande: "Länken har en okänd typ." };
  }

  const supabase = await skapaServerklient();

  const { error } = await supabase.auth.verifyOtp({
    token_hash: tokenHash,
    type: typ as EmailOtpType,
  });

  if (error) {
    console.error("[auth/confirm] verifyOtp misslyckades:", error.message);
    return {
      status: "fel",
      meddelande:
        "Länken gick inte att använda. Den kan ha gått ut eller redan ha använts. Begär en ny inloggningslänk.",
    };
  }

  const cookieStore = await cookies();
  const nasta = sakerNasta(cookieStore.get(NASTA_COOKIE)?.value);
  cookieStore.delete(NASTA_COOKIE);

  redirect(nasta ?? "/");
}
