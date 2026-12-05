import path from "node:path";

import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

export type Sida = {
  /** 1-indexerat sidnummer, precis som PDF-läsare visar det. */
  nummer: number;
  text: string;
};

/**
 * Fälten vi använder ur pdfjs textfragment. Typen deklareras här i stället
 * för att importeras — `TextItem` exporteras inte från paketets rot, och
 * att peka in i `pdfjs-dist/types/src/...` är att binda sig till en intern
 * sökväg som kan flyttas mellan versioner.
 */
type Textfragment = {
  str: string;
  /** Transformationsmatris; index 5 är y-position på sidan. */
  transform: number[];
  height: number;
  hasEOL: boolean;
};

function arTextfragment(item: unknown): item is Textfragment {
  return typeof item === "object" && item !== null && "str" in item;
}

/**
 * pdfjs behöver teckensnittsdata och teckentabeller för att tolka text i
 * dokument som inte bäddar in sina fonter — vanligt i kommunala PDF:er
 * exporterade från Word. Utan dem tappas eller förvanskas tecken.
 */
function pdfjsResurser() {
  // Inte require.resolve: i den paketerade serverkoden byter Next ut det
  // mot ett internt modulnummer, och path.dirname får ett tal i stället
  // för en sökväg. Filerna ligger under node_modules i arbetskatalogen,
  // både lokalt och på Vercel (de tas med via outputFileTracingIncludes i
  // next.config.ts).
  const rot = path.join(process.cwd(), "node_modules", "pdfjs-dist");

  // I Node läser pdfjs de här katalogerna med fs.readFile, alltså med en
  // vanlig filsökväg — en file://-URL som sträng ger "Unable to load font
  // data". Men pdfjs kräver också att värdet slutar med snedstreck, och
  // path.sep ger omvänt snedstreck på Windows. Alltså: path.join plus ett
  // framåtlutat snedstreck, som fs hanterar på båda plattformarna.
  const url = (katalog: string) => `${path.join(rot, katalog)}/`;

  return {
    standardFontDataUrl: url("standard_fonts"),
    cMapUrl: url("cmaps"),
  };
}

/**
 * Extraherar text sida för sida.
 *
 * Sidnumret är inte kosmetik — hela källhänvisningen bygger på det. En
 * ledamot som får ett svar med "Kommunstyrelsens protokoll, sida 47" ska
 * kunna klicka och landa på sida 47.
 */
export async function extraheraSidor(bytes: Uint8Array): Promise<Sida[]> {
  const { standardFontDataUrl, cMapUrl } = pdfjsResurser();

  const dokument = await getDocument({
    data: bytes,
    standardFontDataUrl,
    cMapUrl,
    cMapPacked: true,
    // Ingen JS-exekvering ur PDF:en, och inga externa hämtningar.
    isEvalSupported: false,
    useWorkerFetch: false,
    useSystemFonts: false,
  }).promise;

  try {
    const sidor: Sida[] = [];

    for (let nummer = 1; nummer <= dokument.numPages; nummer++) {
      const sida = await dokument.getPage(nummer);
      const innehall = await sida.getTextContent();
      sidor.push({ nummer, text: fogaSamman(innehall.items) });
      sida.cleanup();
    }

    return sidor;
  } finally {
    await dokument.destroy();
  }
}

/**
 * pdfjs levererar text som fragment, inte som rader. Ett stycke kan vara
 * hundratals fragment, och utan hopfogning blir chunkarna obegripliga för
 * både modellen och fulltextsökningen.
 *
 * `hasEOL` markerar var raden bryts. Vertikala hopp mellan rader tolkas
 * som styckebrott, vilket ger chunkaren naturliga brytpunkter.
 */
function fogaSamman(items: unknown[]): string {
  const rader: string[] = [];
  let rad = "";
  let foregaendeY: number | null = null;
  let radhojd = 0;

  for (const item of items) {
    // Marked content-objekt saknar str och ska hoppas över.
    if (!arTextfragment(item)) continue;

    const y = item.transform[5];
    const hojd = item.height || radhojd;

    // Ett hopp större än ~1,8 radhöjder är ett styckebrott, inte en
    // radbrytning. Tomrad i utdata ger chunkaren något att bryta på.
    if (foregaendeY !== null && radhojd > 0) {
      const hopp = Math.abs(foregaendeY - y);
      if (hopp > radhojd * 1.8) {
        if (rad.trim()) rader.push(rad.trim());
        rader.push("");
        rad = "";
      }
    }

    rad += item.str;

    if (item.hasEOL) {
      if (rad.trim()) rader.push(rad.trim());
      rad = "";
    }

    foregaendeY = y;
    if (hojd > 0) radhojd = hojd;
  }

  if (rad.trim()) rader.push(rad.trim());

  return rader
    .join("\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
