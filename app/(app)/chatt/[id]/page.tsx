import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { kravInloggad } from "@/lib/auth";
import { behoverGdprNotis } from "@/lib/chat/kallor";
import { skapaServerklient } from "@/lib/supabase/server";
import type { Kalla } from "@/lib/types";

import { raderaKonversation } from "../actions";
import { Chatt, type Tur } from "../chatt";
import { Konversationslista } from "../konversationslista";

export const metadata: Metadata = {
  title: "Sparad fråga — BP Politikerstöd",
};

export default async function SparadKonversation({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await kravInloggad();
  const { id } = await params;

  const supabase = await skapaServerklient();

  // RLS avgör åtkomsten. Någon annans konversation ger noll rader och
  // därmed 404 — samma svar som för ett id som inte finns, så det går
  // inte att avgöra vilket av fallen det var.
  const { data: konversation } = await supabase
    .from("conversations")
    .select("id, titel")
    .eq("id", id)
    .maybeSingle();

  if (!konversation) notFound();

  const { data: meddelanden } = await supabase
    .from("messages")
    .select("roll, text, kallor")
    .eq("conversation_id", id)
    .order("skapad", { ascending: true });

  const turer: Tur[] = (meddelanden ?? []).map((m) => {
    if (m.roll === "user") {
      return { roll: "user", text: m.text };
    }

    const kallor = Array.isArray(m.kallor) ? (m.kallor as unknown as Kalla[]) : [];
    return {
      roll: "assistant",
      text: m.text,
      kallor,
      gdprNotis: behoverGdprNotis(kallor),
    };
  });

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/chatt"
          className="text-sm font-medium text-bp-plommon hover:underline"
        >
          ← Ny fråga
        </Link>

        <form action={raderaKonversation}>
          <input type="hidden" name="konversation_id" value={konversation.id} />
          <button
            type="submit"
            className="rounded-lg border border-neutral-300 px-3 py-1.5 text-sm font-medium text-neutral-700 transition hover:bg-neutral-100"
          >
            Radera
          </button>
        </form>
      </div>

      <Chatt startTurer={turer} startKonversation={konversation.id} />
      <Konversationslista aktivId={konversation.id} />
    </>
  );
}
