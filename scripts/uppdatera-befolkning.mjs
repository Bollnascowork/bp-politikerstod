/**
 * Veckobevakning av befolkningen.
 *
 *   node scripts/uppdatera-befolkning.mjs
 *
 * Hämtar SCB:s senaste kvartalssiffra för Bollnäs och skriver in den i
 * lib/fakta.ts om den har ändrats. Körs varje måndag av GitHub Actions
 * (.github/workflows/befolkning.yml), som committar ändringen så att
 * Vercel bygger om. Kan också köras för hand.
 *
 * Källa: SCB, tabell BE0101A/BefolkManadCKM (Folkmängden per månad),
 * region 2183 Bollnäs, ålder och kön totalt. Bara kvartalsmånader
 * (mars, juni, september, december) räknas.
 *
 * Avslutar med felkod om SCB inte svarar eller svaret ser orimligt ut,
 * så att körningen syns som misslyckad i GitHub.
 */
import { readFileSync, writeFileSync } from "node:fs";

const TABELL =
  "https://api.scb.se/OV0104/v1/doris/sv/ssd/BE/BE0101/BE0101A/BefolkManadCKM";
const REGION = "2183";
const FAKTA = new URL("../lib/fakta.ts", import.meta.url);

/** Rimlighetsgräns. Ligger siffran utanför är något fel i svaret. */
const MIN = 20_000;
const MAX = 40_000;

const KVARTALSSLUT = { "03": "31", "06": "30", "09": "30", "12": "31" };

function fel(meddelande) {
  console.error(`Befolkningen uppdaterades inte: ${meddelande}`);
  process.exit(1);
}

async function hamta(url, init) {
  const svar = await fetch(url, init);
  if (!svar.ok) fel(`SCB svarade ${svar.status} för ${url}`);
  return svar.json();
}

const meta = await hamta(TABELL);
const tid = meta.variables?.find((v) => v.code === "Tid")?.values ?? [];
const senasteKvartal = tid.filter((t) => /^\d{4}M(03|06|09|12)$/.test(t)).at(-1);
if (!senasteKvartal) fel("hittade ingen kvartalsmånad i tabellen");

const data = await hamta(TABELL, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    query: [
      { code: "Region", selection: { filter: "item", values: [REGION] } },
      { code: "Alder", selection: { filter: "item", values: ["TotSA"] } },
      { code: "Kon", selection: { filter: "item", values: ["TotSa"] } },
      { code: "Tid", selection: { filter: "item", values: [senasteKvartal] } },
    ],
    response: { format: "json" },
  }),
});

const antal = Number(data.data?.[0]?.values?.[0]);
if (!Number.isInteger(antal) || antal < MIN || antal > MAX) {
  fel(`orimligt värde från SCB: ${data.data?.[0]?.values?.[0]}`);
}

const ar = senasteKvartal.slice(0, 4);
const manad = senasteKvartal.slice(5);
const per = `${ar}-${manad}-${KVARTALSSLUT[manad]}`;

const kallkod = readFileSync(FAKTA, "utf8");
const monster = /(antal: )[\d_]+(,\s*per: ")(\d{4}-\d{2}-\d{2})(")/;
const nuvarande = kallkod.match(monster);
if (!nuvarande) fel("hittade inte BEFOLKNING i lib/fakta.ts");

const antalMedStreck = String(antal).replace(/\B(?=(\d{3})+(?!\d))/g, "_");
const nyKod = kallkod.replace(monster, `$1${antalMedStreck}$2${per}$4`);

if (nyKod === kallkod) {
  console.log(`Oförändrat: ${antal} per ${per}.`);
} else {
  writeFileSync(FAKTA, nyKod);
  console.log(`Uppdaterat: ${antal} per ${per} (förut per ${nuvarande[3]}).`);
}
