/**
 * Tar bort allt som RLS-testerna (tests/rls.test.ts) skapar.
 *
 *   node scripts/rensa-testdata.mjs
 *
 * Testerna körs mot det skarpa projektet och städar efter sig, men kraschar
 * en körning halvvägs kan rester bli kvar. Kör det här skriptet före
 * lansering, och när som helst efter en avbruten testkörning.
 *
 * Skriptet rör BARA data med testmärkningen nedan. Använder service role.
 */
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

import { createClient } from "@supabase/supabase-js";

// --- Märkning. Testerna importerar härifrån, så den finns på ett ställe. ---

/** E-post för testanvändare: rls-test-<roll>@example.com. example.com tar aldrig emot post. */
export const TEST_EPOST_PREFIX = "rls-test-";
export const TEST_EPOST_DOMAN = "@example.com";
/** Dokumenttitlar, mötesorgan och källnamn börjar med detta. */
export const TEST_MARKERING = "RLS-TEST";
/** Mapp i bucketen dokument. */
export const TEST_MAPP = "rls-test";

const BUCKET = "dokument";

export function arTestEpost(epost) {
  return (
    typeof epost === "string" &&
    epost.startsWith(TEST_EPOST_PREFIX) &&
    epost.endsWith(TEST_EPOST_DOMAN)
  );
}

/** Läser .env.local in i process.env, utan att skriva över satta värden. */
export function lasEnvLocal() {
  let innehall;
  try {
    innehall = readFileSync(".env.local", "utf8");
  } catch {
    return;
  }
  for (const rad of innehall.split(/\r?\n/)) {
    const traff = rad.match(/^([A-Z_]+)=(.*)$/);
    if (traff && !process.env[traff[1]]) process.env[traff[1]] = traff[2].trim();
  }
}

export function skapaServiceklient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRole) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL och SUPABASE_SERVICE_ROLE_KEY måste vara satta i .env.local",
    );
  }
  return createClient(url, serviceRole, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Alla auth-användare med testmärkt e-post. */
export async function hittaTestanvandare(admin) {
  const hittade = [];
  for (let sida = 1; ; sida++) {
    const { data, error } = await admin.auth.admin.listUsers({ page: sida, perPage: 1000 });
    if (error) throw error;
    hittade.push(...data.users.filter((u) => arTestEpost(u.email)));
    if (data.users.length < 1000) break;
  }
  return hittade;
}

function kontrollera(steg, { error }) {
  if (error) throw new Error(`${steg}: ${error.message}`);
}

/**
 * Raderar all testmärkt data. Ordningen spelar roll: rader som pekar på
 * profiles utan on delete cascade måste bort innan användarna raderas.
 * Returnerar en sammanställning av vad som togs bort.
 */
export async function rensaTestdata(admin) {
  const anvandare = await hittaTestanvandare(admin);
  const ids = anvandare.map((u) => u.id);

  if (ids.length > 0) {
    kontrollera("audit_log", await admin.from("audit_log").delete().in("user_id", ids));
    kontrollera("arguments", await admin.from("arguments").delete().in("skapad_av", ids));
    kontrollera("briefs", await admin.from("briefs").delete().in("skapad_av", ids));
    kontrollera(
      "documents (uppladdad_av)",
      await admin.from("documents").update({ uppladdad_av: null }).in("uppladdad_av", ids),
    );
  }

  // chunks och ingest_jobs försvinner med dokumentet (on delete cascade).
  const dok = await admin
    .from("documents")
    .delete()
    .like("titel", `${TEST_MARKERING}%`)
    .select("id");
  kontrollera("documents", dok);

  const moten = await admin
    .from("meetings")
    .delete()
    .eq("organ", TEST_MARKERING)
    .select("id");
  kontrollera("meetings", moten);

  const kallor = await admin
    .from("sources")
    .delete()
    .like("namn", `${TEST_MARKERING}%`)
    .select("id");
  kontrollera("sources", kallor);

  const { data: filer, error: listfel } = await admin.storage
    .from(BUCKET)
    .list(TEST_MAPP, { limit: 1000 });
  if (listfel) throw new Error(`storage list: ${listfel.message}`);
  const sokvagar = (filer ?? []).map((f) => `${TEST_MAPP}/${f.name}`);
  if (sokvagar.length > 0) {
    const { error } = await admin.storage.from(BUCKET).remove(sokvagar);
    if (error) throw new Error(`storage remove: ${error.message}`);
  }

  // profiles, conversations och messages följer med (on delete cascade).
  for (const id of ids) {
    const { error } = await admin.auth.admin.deleteUser(id);
    if (error) throw new Error(`deleteUser ${id}: ${error.message}`);
  }

  return {
    anvandare: ids.length,
    dokument: dok.data?.length ?? 0,
    moten: moten.data?.length ?? 0,
    kallor: kallor.data?.length ?? 0,
    filer: sokvagar.length,
  };
}

// --- Körs som skript ------------------------------------------------------

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  lasEnvLocal();
  try {
    const resultat = await rensaTestdata(skapaServiceklient());
    console.log("Borttaget:", resultat);
  } catch (fel) {
    console.error("Städningen misslyckades:", fel.message);
    process.exit(1);
  }
}
