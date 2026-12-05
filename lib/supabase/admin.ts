import { createClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/database.types";

/**
 * Supabase-klient med service role. Går förbi RLS.
 *
 * Får bara användas serverside och bara där det verkligen behövs:
 * ingest-workern (som skriver chunks utan att vara inloggad),
 * revisionsloggen, signerade Storage-URL:er och utbildningens framsteg
 * och körkort (som rättas på servern och inte får skrivas av användaren
 * själv, se app/(app)/utbildning/actions.ts).
 *
 * Använd aldrig den här för att läsa dokument åt en användare — då
 * kringgås sekretessfiltreringen. Använd `skapaServerklient()` i stället.
 */
export function skapaAdminklient(): SupabaseClient<Database> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL och SUPABASE_SERVICE_ROLE_KEY måste vara satta",
    );
  }

  if (typeof window !== "undefined") {
    throw new Error("Adminklienten får inte användas i webbläsaren");
  }

  return createClient<Database>(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
