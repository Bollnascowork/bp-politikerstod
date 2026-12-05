import { headers } from "next/headers";

/**
 * Appens publika bas-URL, utan avslutande snedstreck.
 *
 * Används för `emailRedirectTo` i magic link-utskicket. Ordningen är
 * medveten: en explicit satt URL vinner alltid över Host-headern, som en
 * angripare kan förfalska. Supabase allowlistar dessutom redirect-URL:er,
 * så en förfalskad host faller tillbaka på projektets Site URL.
 */
export async function appUrl(): Promise<string> {
  const explicit = process.env.NEXT_PUBLIC_APP_URL;
  if (explicit) return explicit.replace(/\/$/, "");

  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL ?? process.env.VERCEL_URL;
  if (vercel) return `https://${vercel}`;

  const h = await headers();
  const host = h.get("host") ?? "localhost:3000";
  const protokoll = host.startsWith("localhost") ? "http" : "https";
  return `${protokoll}://${host}`;
}

/**
 * Saniterar en väg som ska användas för redirect efter inloggning.
 * Bara interna vägar tillåts — annars kan en inloggningslänk användas
 * för att skicka användaren vidare till en främmande sajt.
 */
export function sakerNasta(varde: string | null | undefined): string | null {
  if (!varde) return null;
  if (!varde.startsWith("/")) return null;
  if (varde.startsWith("//")) return null;
  return varde;
}
