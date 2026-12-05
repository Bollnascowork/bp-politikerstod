import type { Serverklient } from "@/lib/supabase/server";
import type { Kalla } from "@/lib/types";

/** Titel i listan. Frågan är nästan alltid den bästa beskrivningen. */
export function titelFran(fraga: string): string {
  const rensad = fraga.replace(/\s+/g, " ").trim();
  if (rensad.length <= 70) return rensad;
  const brytpunkt = rensad.lastIndexOf(" ", 70);
  return `${rensad.slice(0, brytpunkt > 30 ? brytpunkt : 70)}…`;
}

/**
 * Hämtar en konversation som användaren äger, eller skapar en ny.
 *
 * Ägarskapet kontrolleras inte i kod utan av RLS: `conv_own` släpper bara
 * fram rader där `user_id = auth.uid()`. Skickar någon in ett främmande
 * konversations-id får de tillbaka null och en ny konversation skapas —
 * de kan alltså inte skriva in sig i någon annans historik.
 */
export async function hamtaEllerSkapaKonversation(
  supabase: Serverklient,
  userId: string,
  konversationId: string | null,
  fraga: string,
): Promise<string | null> {
  if (konversationId) {
    const { data } = await supabase
      .from("conversations")
      .select("id")
      .eq("id", konversationId)
      .maybeSingle();

    if (data) return data.id;
  }

  const { data, error } = await supabase
    .from("conversations")
    .insert({ user_id: userId, titel: titelFran(fraga) })
    .select("id")
    .single();

  if (error) {
    console.error("[chatt] kunde inte skapa konversation:", error.message);
    return null;
  }

  return data.id;
}

/**
 * Sparar frågan och svaret.
 *
 * Källorna sparas med svaret, inte bara texten. Utan dem blir en sparad
 * konversation obrukbar för sitt syfte: hänvisningarna [1] i texten pekar
 * på ingenting, och då går svaret inte att kontrollera i efterhand.
 */
export async function sparaMeddelanden(
  supabase: Serverklient,
  konversationId: string,
  fraga: string,
  svar: string,
  kallor: Kalla[],
): Promise<void> {
  const { error } = await supabase.from("messages").insert([
    { conversation_id: konversationId, roll: "user", text: fraga, kallor: [] },
    {
      conversation_id: konversationId,
      roll: "assistant",
      text: svar,
      kallor: JSON.parse(JSON.stringify(kallor)),
    },
  ]);

  if (error) {
    console.error("[chatt] kunde inte spara meddelanden:", error.message);
  }
}
