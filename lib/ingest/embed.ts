import OpenAI from "openai";

/**
 * Embeddingmodell. Dimensionen (1536) ligger i migrationen som
 * `extensions.vector(1536)` — byts modellen måste kolumnen och HNSW-indexet
 * byggas om, och alla chunkar embeddas på nytt.
 */
export const EMBEDDING_MODELL = "text-embedding-3-small";
export const EMBEDDING_DIMENSION = 1536;

/** Så många chunkar per API-anrop. Håller anropen under storleksgränsen. */
const BATCHSTORLEK = 64;

let klient: OpenAI | null = null;

function openai(): OpenAI {
  if (!klient) {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) throw new Error("OPENAI_API_KEY saknas");
    klient = new OpenAI({ apiKey });
  }
  return klient;
}

/**
 * Embeddar en lista texter och returnerar vektorerna i samma ordning.
 *
 * Ordningen är inte en detalj: vektorn måste hamna på rätt chunk, annars
 * pekar källhänvisningarna på fel ställe i dokumentet.
 */
export async function embedda(texter: string[]): Promise<number[][]> {
  if (texter.length === 0) return [];

  const vektorer: number[][] = [];

  for (let i = 0; i < texter.length; i += BATCHSTORLEK) {
    const batch = texter.slice(i, i + BATCHSTORLEK);

    const svar = await medForsok(() =>
      openai().embeddings.create({
        model: EMBEDDING_MODELL,
        input: batch,
      }),
    );

    // API:et returnerar ett index per rad. Sortera på det i stället för
    // att lita på svarsordningen.
    const sorterat = [...svar.data].sort((a, b) => a.index - b.index);

    if (sorterat.length !== batch.length) {
      throw new Error(
        `Fick ${sorterat.length} embeddings för ${batch.length} texter`,
      );
    }

    for (const rad of sorterat) {
      if (rad.embedding.length !== EMBEDDING_DIMENSION) {
        throw new Error(
          `Oväntad dimension ${rad.embedding.length}, förväntade ${EMBEDDING_DIMENSION}`,
        );
      }
      vektorer.push(rad.embedding);
    }
  }

  return vektorer;
}

/** Embeddar en enskild fråga. Samma modell som chunkarna, annars blir avstånden meningslösa. */
export async function embeddaFraga(fraga: string): Promise<number[]> {
  const [vektor] = await embedda([fraga]);
  if (!vektor) throw new Error("Kunde inte embedda frågan");
  return vektor;
}

/** pgvector tar emot vektorn som "[0.1,0.2,...]" över PostgREST. */
export function tillVektorLiteral(vektor: number[]): string {
  return `[${vektor.join(",")}]`;
}

/**
 * Tre försök med växande väntetid. Ett hundrasidigt dokument ger många
 * anrop, och ett enda 429 mitt i ska inte kasta bort hela jobbet.
 */
async function medForsok<T>(gor: () => Promise<T>, forsok = 3): Promise<T> {
  let senasteFel: unknown;

  for (let i = 0; i < forsok; i++) {
    try {
      return await gor();
    } catch (fel) {
      senasteFel = fel;
      const status = (fel as { status?: number })?.status;
      // Fel i anropet självt går inte över av att vänta.
      if (status && status < 500 && status !== 429) throw fel;
      if (i < forsok - 1) {
        await new Promise((r) => setTimeout(r, 1000 * 2 ** i));
      }
    }
  }

  throw senasteFel;
}
