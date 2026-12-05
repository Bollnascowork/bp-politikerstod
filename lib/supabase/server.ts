import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/database.types";

export type Serverklient = SupabaseClient<Database>;

/**
 * Supabase-klient bunden till den inloggades session.
 *
 * Använd den här överallt där RLS ska gälla — sidor, server actions och
 * route handlers. Särskilt viktigt för `sok_chunks`, som är `security
 * invoker`: körs den utan användarsession returnerar `tillatna_nivaer()`
 * en tom array och sökningen ger noll träffar.
 *
 * Skapa en ny klient per request. Återanvänd aldrig en klient mellan
 * requests — då läcker sessioner mellan användare.
 */
export async function skapaServerklient(): Promise<Serverklient> {
  const cookieStore = await cookies();

  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options);
            }
          } catch {
            // Server components får inte skriva cookies. Det är väntat:
            // proxy.ts har redan uppdaterat sessionen för den här requesten.
          }
        },
      },
    },
  );
}
