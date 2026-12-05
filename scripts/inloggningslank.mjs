/**
 * Skapar en inloggningslänk utan att gå via e-post.
 *
 *   node scripts/inloggningslank.mjs din@adress.se
 *
 * Två användningsområden: testa inloggningsflödet innan SMTP är på plats,
 * och hjälpa en ledamot vars mejl fastnar i kommunens spamfilter.
 *
 * Använder service role. Kör bara lokalt, och dela aldrig länken skriptet
 * skriver ut — den loggar in den som klickar, som den användaren.
 */
import { readFileSync } from "node:fs";

import { createClient } from "@supabase/supabase-js";

// Läs .env.local själv; skriptet körs utanför Next.
for (const rad of readFileSync(".env.local", "utf8").split("\n")) {
  const traff = rad.match(/^([A-Z_]+)=(.*)$/);
  if (traff && !process.env[traff[1]]) process.env[traff[1]] = traff[2].trim();
}

const epost = process.argv[2];
if (!epost) {
  console.error("Ange e-postadress: node scripts/inloggningslank.mjs din@adress.se");
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY;
const app = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

if (!url || !serviceRole) {
  console.error(
    "NEXT_PUBLIC_SUPABASE_URL och SUPABASE_SERVICE_ROLE_KEY måste vara satta i .env.local",
  );
  process.exit(1);
}

const admin = createClient(url, serviceRole, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const { data, error } = await admin.auth.admin.generateLink({
  type: "magiclink",
  email: epost,
  options: { redirectTo: `${app}/auth/confirm` },
});

if (error) {
  console.error("Misslyckades:", error.message);
  if (/not found|does not exist/i.test(error.message)) {
    console.error(
      "\nAnvändaren finns inte i auth.users. Lägg upp den under Authentication -> Users först.",
    );
  }
  process.exit(1);
}

console.log(`\nAnvändare: ${data.user?.email}\n`);
console.log("Klistra in i webbläsaren:\n");
console.log(`${app}/auth/confirm?token_hash=${data.properties.hashed_token}&type=email\n`);
console.log("Du ska mötas av en knapp — inte bli inloggad direkt.");
