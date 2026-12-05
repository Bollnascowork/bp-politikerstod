import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";

import { hamtaAnvandare } from "@/lib/auth";
import { korKo } from "@/lib/ingest/kor";

// pdfjs och embeddings behöver Node, inte edge. Bearbetningen av en tjock
// kallelse tar tid — 300 sekunder är taket på Vercel Pro.
export const runtime = "nodejs";
export const maxDuration = 300;
export const dynamic = "force-dynamic";

const MAX_JOBB = 5;

/**
 * Kör ingest-kön.
 *
 * Två sätt att komma in:
 * - GET från Vercel Cron (vercel.json), med `Authorization: Bearer
 *   $CRON_SECRET`. Vercel Cron anropar alltid med GET. Den här vägen
 *   kräver hemligheten och godtar aldrig en inloggad session: en GET ska
 *   inte kunna startas av att någon följer en länk.
 * - POST från en inloggad admin, eller med hemligheten.
 *
 * Rutten är undantagen från proxyns inloggningskrav, så auktoriseringen
 * här är den enda som finns.
 */
export async function GET(request: NextRequest) {
  if (!arCron(request)) {
    return Response.json({ fel: "Ej behörig" }, { status: 401 });
  }
  return korOchSvara(request);
}

export async function POST(request: NextRequest) {
  if (!arCron(request) && !(await arInloggadAdmin())) {
    return Response.json({ fel: "Ej behörig" }, { status: 401 });
  }
  return korOchSvara(request);
}

async function korOchSvara(request: NextRequest): Promise<Response> {
  const antal = Number(request.nextUrl.searchParams.get("antal") ?? MAX_JOBB);
  const maxJobb = Number.isFinite(antal)
    ? Math.min(Math.max(Math.trunc(antal), 1), MAX_JOBB)
    : MAX_JOBB;

  try {
    const resultat = await korKo(maxJobb);

    return Response.json({
      korda: resultat.length,
      klara: resultat.filter((r) => r.status === "klar").length,
      fel: resultat.filter((r) => r.status === "fel").length,
      resultat,
    });
  } catch (fel) {
    const meddelande = fel instanceof Error ? fel.message : String(fel);
    console.error("[api/ingest] oväntat fel:", meddelande);
    return Response.json({ fel: meddelande }, { status: 500 });
  }
}

/** Bär anropet rätt `CRON_SECRET`? Saknas hemligheten släpps ingen igenom. */
function arCron(request: NextRequest): boolean {
  const hemlighet = process.env.CRON_SECRET;
  const header = request.headers.get("authorization");
  if (!hemlighet || !header?.startsWith("Bearer ")) return false;
  return likaKonstantTid(header.slice(7), hemlighet);
}

async function arInloggadAdmin(): Promise<boolean> {
  const anvandare = await hamtaAnvandare();
  return anvandare?.profil?.aktiv === true && anvandare.profil.roll === "admin";
}

/**
 * Jämförelse i konstant tid. En vanlig `===` avslöjar hur många tecken
 * som stämmer via svarstiden, vilket gör hemligheten gissningsbar.
 */
function likaKonstantTid(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}
