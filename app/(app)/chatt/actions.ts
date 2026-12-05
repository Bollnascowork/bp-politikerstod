"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { kravInloggad } from "@/lib/auth";
import { skapaServerklient } from "@/lib/supabase/server";

/**
 * Raderar en konversation med alla dess meddelanden (kaskad i schemat).
 *
 * Ingen ägarkontroll i kod behövs — `conv_own` i RLS gör att en delete
 * mot någon annans konversation träffar noll rader. Kravspecen kräver
 * gallringsrutiner för konversationer; det här är den manuella delen.
 */
export async function raderaKonversation(formData: FormData): Promise<void> {
  await kravInloggad();

  const id = String(formData.get("konversation_id") ?? "");
  if (!id) return;

  const supabase = await skapaServerklient();
  const { error } = await supabase.from("conversations").delete().eq("id", id);

  if (error) {
    console.error("[chatt] kunde inte radera konversation:", error.message);
  }

  revalidatePath("/chatt");
  redirect("/chatt");
}
