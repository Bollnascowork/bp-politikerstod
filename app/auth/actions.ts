"use server";

import { redirect } from "next/navigation";

import { skapaServerklient } from "@/lib/supabase/server";

/**
 * Loggar ut. Anropas som form action, alltså POST — en utloggning via GET
 * kan triggas av länkförhandsvisningar och prefetch.
 */
export async function loggaUt(): Promise<void> {
  const supabase = await skapaServerklient();
  await supabase.auth.signOut();
  redirect("/login");
}
