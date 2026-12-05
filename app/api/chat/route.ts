import Anthropic from "@anthropic-ai/sdk";
import type { NextRequest } from "next/server";

import { hamtaAnvandare } from "@/lib/auth";
import {
  behoverGdprNotis,
  formateraUnderlag,
  tillKallor,
} from "@/lib/chat/kallor";
import {
  hamtaEllerSkapaKonversation,
  sparaMeddelanden,
} from "@/lib/chat/konversationer";
import { PAMINNELSE, SYSTEMPROMPT } from "@/lib/chat/systemprompt";
import { embeddaFraga, tillVektorLiteral } from "@/lib/ingest/embed";
import { skapaServerklient } from "@/lib/supabase/server";
import type { ChattHandelse, Sokträff } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 120;
export const dynamic = "force-dynamic";

/** Så många chunkar hämtas som underlag. */
const ANTAL_TRAFFAR = 12;

/** Så många tidigare turer skickas med. Håller kontexten och kostnaden nere. */
const HISTORIK_TURER = 6;

const MAX_FRAGA = 2000;

const MODELL = "claude-opus-5";

type Begaran = {
  fraga?: unknown;
  organ?: unknown;
  franDatum?: unknown;
  historik?: unknown;
  konversationId?: unknown;
};

type Tur = { roll: "user" | "assistant"; text: string };

export async function POST(request: NextRequest) {
  // Inloggning kontrolleras här och inte via kravInloggad(), som
  // redirectar — en fetch vill ha 401, inte en inloggningssida som svar.
  const anvandare = await hamtaAnvandare();
  if (!anvandare?.profil?.aktiv) {
    return Response.json({ fel: "Ej behörig" }, { status: 401 });
  }

  let kropp: Begaran;
  try {
    kropp = await request.json();
  } catch {
    return Response.json({ fel: "Ogiltig begäran" }, { status: 400 });
  }

  const fraga = typeof kropp.fraga === "string" ? kropp.fraga.trim() : "";
  if (!fraga) {
    return Response.json({ fel: "Ingen fråga angiven" }, { status: 400 });
  }
  if (fraga.length > MAX_FRAGA) {
    return Response.json({ fel: "Frågan är för lång" }, { status: 400 });
  }

  const organ = typeof kropp.organ === "string" && kropp.organ ? kropp.organ : null;
  const franDatum =
    typeof kropp.franDatum === "string" && /^\d{4}-\d{2}-\d{2}$/.test(kropp.franDatum)
      ? kropp.franDatum
      : null;
  const historik = lasHistorik(kropp.historik);
  const inkommandeKonversation =
    typeof kropp.konversationId === "string" && kropp.konversationId
      ? kropp.konversationId
      : null;

  try {
    // Sökningen körs med användarens egen klient. `sok_chunks` är
    // security invoker, så det är den inloggades roll som avgör vilka
    // sekretessnivåer som kommer med. Med service role hade filtreringen
    // fallit bort helt.
    const supabase = await skapaServerklient();
    const vektor = await embeddaFraga(fraga);

    const { data, error } = await supabase.rpc("sok_chunks", {
      fraga,
      fraga_vektor: tillVektorLiteral(vektor),
      antal: ANTAL_TRAFFAR,
      organ_filter: organ,
      fran_datum: franDatum,
    });

    if (error) {
      console.error("[api/chat] sok_chunks misslyckades:", error.message);
      return Response.json({ fel: "Sökningen misslyckades" }, { status: 500 });
    }

    const kallor = tillKallor((data ?? []) as Sokträff[]);

    const konversationId = await hamtaEllerSkapaKonversation(
      supabase,
      anvandare.profil.id,
      inkommandeKonversation,
      fraga,
    );

    // Inga träffar: svara utan att blanda in modellen. Det är både
    // billigare och mer förutsägbart än att be den svara på ingenting.
    if (kallor.length === 0) {
      const svarstext =
        "Jag hittar inget stöd för detta i underlaget. Det kan bero på att dokumentet inte är uppladdat än, eller på att din behörighet inte omfattar det.";

      if (konversationId) {
        await sparaMeddelanden(supabase, konversationId, fraga, svarstext, []);
      }

      return ndjsonSvar(async (skicka) => {
        if (konversationId) skicka({ typ: "konversation", id: konversationId });
        skicka({ typ: "kallor", kallor: [], gdprNotis: false });
        skicka({ typ: "text", text: svarstext });
      });
    }

    const anthropic = new Anthropic();

    return ndjsonSvar(async (skicka) => {
      if (konversationId) skicka({ typ: "konversation", id: konversationId });

      skicka({
        typ: "kallor",
        kallor,
        gdprNotis: behoverGdprNotis(kallor),
      });

      const strom = anthropic.messages.stream({
        model: MODELL,
        max_tokens: 16000,
        system: SYSTEMPROMPT,
        // Låg effort håller tänkandet kort. Kravspecen kräver första
        // token under tre sekunder, och underlaget är redan framsökt —
        // uppgiften är att läsa och sammanfatta, inte att grubbla.
        output_config: { effort: "low" },
        messages: [
          ...historik.map((tur) => ({
            role: tur.roll,
            content: tur.text,
          })),
          {
            role: "user" as const,
            content: `Underlag:\n\n${formateraUnderlag(kallor)}\n\n---\n\nFråga: ${fraga}\n\n${PAMINNELSE}`,
          },
        ],
      });

      let svarstext = "";

      try {
        for await (const handelse of strom) {
          if (
            handelse.type === "content_block_delta" &&
            handelse.delta.type === "text_delta"
          ) {
            svarstext += handelse.delta.text;
            skicka({ typ: "text", text: handelse.delta.text });
          }
        }

        const slutligt = await strom.finalMessage();
        if (slutligt.stop_reason === "refusal") {
          skicka({
            typ: "fel",
            meddelande:
              "Modellen avböjde att svara på frågan. Formulera om den, eller kontakta administratören om det upprepas.",
          });
        }
      } finally {
        // Spara även om strömmen bröts. Ett halvt svar med sina källor är
        // mer värt i historiken än ett tomt hål, och användaren har redan
        // hunnit läsa det som kom fram.
        if (konversationId && svarstext) {
          await sparaMeddelanden(
            supabase,
            konversationId,
            fraga,
            svarstext,
            kallor,
          );
        }
      }
    });
  } catch (fel) {
    const meddelande = fel instanceof Error ? fel.message : String(fel);
    console.error("[api/chat] oväntat fel:", meddelande);
    return Response.json({ fel: "Något gick fel" }, { status: 500 });
  }
}

/**
 * Strömmar NDJSON: en JSON-rad per händelse.
 *
 * Källorna skickas som första raden, före modellens text, så att klienten
 * kan rendera källkorten direkt medan svaret fortfarande skrivs.
 */
function ndjsonSvar(
  kor: (skicka: (handelse: ChattHandelse) => void) => Promise<void>,
): Response {
  const encoder = new TextEncoder();

  const strom = new ReadableStream<Uint8Array>({
    async start(controller) {
      const skicka = (handelse: ChattHandelse) => {
        controller.enqueue(encoder.encode(`${JSON.stringify(handelse)}\n`));
      };

      try {
        await kor(skicka);
      } catch (fel) {
        const meddelande = fel instanceof Error ? fel.message : String(fel);
        console.error("[api/chat] fel under strömning:", meddelande);
        skicka({
          typ: "fel",
          meddelande: "Svaret avbröts. Försök igen.",
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(strom, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
      // Hindrar proxyservrar från att buffra strömmen.
      "X-Accel-Buffering": "no",
    },
  });
}

function lasHistorik(varde: unknown): Tur[] {
  if (!Array.isArray(varde)) return [];

  return varde
    .filter(
      (t): t is Tur =>
        typeof t === "object" &&
        t !== null &&
        (t as Tur).roll !== undefined &&
        ((t as Tur).roll === "user" || (t as Tur).roll === "assistant") &&
        typeof (t as Tur).text === "string" &&
        (t as Tur).text.length > 0,
    )
    .slice(-HISTORIK_TURER)
    .map((t) => ({ roll: t.roll, text: t.text.slice(0, MAX_FRAGA) }));
}
