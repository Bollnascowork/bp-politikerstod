import Link from "next/link";

import { datumTid } from "@/lib/format";
import { skapaServerklient } from "@/lib/supabase/server";

/**
 * De senaste sparade konversationerna.
 *
 * RLS (`conv_own`) gör att bara den inloggades egna kommer med — ingen
 * filtrering på user_id behövs här, och skulle den glömmas bort läcker
 * ändå ingenting.
 */
export async function Konversationslista({ aktivId }: { aktivId?: string }) {
  const supabase = await skapaServerklient();

  const { data } = await supabase
    .from("conversations")
    .select("id, titel, skapad")
    .order("skapad", { ascending: false })
    .limit(15);

  const konversationer = data ?? [];
  if (konversationer.length === 0) return null;

  return (
    <section className="mt-8 border-t border-bp-dis pt-5">
      <h2 className="text-sm font-semibold text-neutral-600">
        Sparade frågor
      </h2>

      <ul className="mt-2 divide-y divide-bp-dis">
        {konversationer.map((k) => (
          <li key={k.id}>
            <Link
              href={`/chatt/${k.id}`}
              aria-current={k.id === aktivId ? "page" : undefined}
              className={[
                "block rounded-lg px-2 py-2.5 transition hover:bg-bp-dis/50",
                k.id === aktivId ? "bg-bp-dis/60" : "",
              ].join(" ")}
            >
              <p className="text-bp-svart">{k.titel ?? "Utan titel"}</p>
              <p className="mt-0.5 text-xs text-neutral-500">
                {datumTid(k.skapad)}
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
