import Image from "next/image";

import { loggaUt } from "@/app/auth/actions";
import { kravInloggad } from "@/lib/auth";
import { skapaServerklient } from "@/lib/supabase/server";
import { synligNav } from "@/lib/nav";
import { ROLL_ETIKETT } from "@/lib/types";

import { Navigering } from "./navigering";

/**
 * Appskalet för allt som kräver inloggning.
 *
 * `kravInloggad()` är det som faktiskt skyddar sidorna — proxy.ts gör bara
 * en grovsortering och kan i vissa driftlägen köras på en CDN-nod. Varje
 * sida under den här layouten ärver skyddet, men sidor som gör egna
 * databasfrågor bör ändå anropa `kravInloggad()`/`kravRoll()` själva för
 * att få tag på profilen.
 */
export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { profil } = await kravInloggad();
  const poster = synligNav(profil.roll);

  const supabase = await skapaServerklient();
  const { data: korkort } = await supabase
    .from("korkort")
    .select("profile_id")
    .eq("profile_id", profil.id)
    .maybeSingle();

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-bp-dis">
        <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-4 px-5 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <Image
              src="/bp-symbol.png"
              alt=""
              width={36}
              height={36}
              priority
              className="size-9 shrink-0 rounded-full"
            />
            <div className="min-w-0">
              <p className="truncate font-semibold tracking-tight text-bp-svart">
                BP Politikerstöd
              </p>
              <p className="truncate text-sm text-neutral-600">
                {profil.namn} · {ROLL_ETIKETT[profil.roll]}
                {korkort && (
                  <span className="ml-2 rounded-full bg-bp-plommon px-2 py-0.5 text-xs font-medium text-white">
                    BP-körkort
                  </span>
                )}
              </p>
            </div>
          </div>

          <form action={loggaUt}>
            <button
              type="submit"
              className="shrink-0 rounded-lg border border-neutral-300 px-3 py-2 text-sm font-medium text-neutral-700 transition hover:bg-neutral-100"
            >
              Logga ut
            </button>
          </form>
        </div>

        {/*
          En enda navigering. Klasserna i komponenten gör den till en
          fast flikrad längst ner på mobil och en rad i sidhuvudet på
          större skärmar — två renderingar hade gett dubbla landmärken
          för skärmläsare.
        */}
        <div className="mx-auto w-full max-w-3xl px-5 pb-0 sm:pb-2">
          <Navigering poster={poster} />
        </div>
      </header>

      {/* pb så att flikraden på mobil inte täcker innehållets slut */}
      <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-6 pb-24 sm:pb-6">
        {children}
      </main>
    </div>
  );
}
