/**
 * Regler för BP-körkortet (kravspec-portal §5). Rena funktioner utan
 * databas eller Next, så att de kan enhetstestas.
 */

/** Minsta andel rätt för att en modul ska räknas som klar, i procent. */
export const GODKAND_GRANS = 80;

export type Quizfraga = {
  fraga: string;
  alternativ: string[];
  /** Index i `alternativ`, räknat från 0. (I MDX-filen skrivs det från 1.) */
  ratt: number;
  forklaring: string;
};

/** Hur en modul avslutas: med quiz, eller med en loggad publicering (modul 7). */
export type Avslut = "quiz" | "publicering";

export type Modulinfo = {
  slug: string;
  titel: string;
  ordning: number;
  sammanfattning: string;
  /** Utkast syns bara för admin och gruppledare. */
  utkast: boolean;
  /** Fördjupning ligger utanför körkortet. */
  fordjupning: boolean;
  avslut: Avslut;
  kallor: string[];
  quiz: Quizfraga[];
};

export type Framsteg = {
  modul_slug: string;
  last_at: string | null;
  quiz_poang: number | null;
  klar_at: string | null;
};

export type Modulstatus = "ej_paborjad" | "last" | "klar";

export const STATUS_ETIKETT: Record<Modulstatus, string> = {
  ej_paborjad: "Ej påbörjad",
  last: "Påbörjad",
  klar: "Klar",
};

/** Andel rätt i procent, avrundat nedåt. Obesvarade frågor räknas som fel. */
export function raknaPoang(quiz: Quizfraga[], svar: number[]): number {
  if (quiz.length === 0) return 0;
  const ratt = quiz.filter((f, i) => svar[i] === f.ratt).length;
  return Math.floor((ratt / quiz.length) * 100);
}

export function arGodkand(poang: number): boolean {
  return poang >= GODKAND_GRANS;
}

export function modulstatus(framsteg: Framsteg | undefined): Modulstatus {
  if (framsteg?.klar_at) return "klar";
  if (framsteg?.last_at) return "last";
  return "ej_paborjad";
}

/** De moduler som krävs för körkortet: allt utom fördjupning. */
export function obligatoriska(moduler: Modulinfo[]): Modulinfo[] {
  return moduler.filter((m) => !m.fordjupning);
}

/**
 * Har personen klarat körkortet?
 *
 * Kräver att varje obligatorisk modul är klar OCH publicerad. Så länge
 * någon obligatorisk modul är utkast kan ingen få körkort — inte heller
 * admin, som ser utkasten och kan göra deras quiz under granskningen.
 */
export function harKlaratKorkort(moduler: Modulinfo[], framsteg: Framsteg[]): boolean {
  const kravda = obligatoriska(moduler);
  if (kravda.length === 0) return false;
  if (kravda.some((m) => m.utkast)) return false;

  const klara = new Set(framsteg.filter((f) => f.klar_at).map((f) => f.modul_slug));
  return kravda.every((m) => klara.has(m.slug));
}

/** Antal klara av de obligatoriska, för framstegsstapeln. */
export function antalKlara(moduler: Modulinfo[], framsteg: Framsteg[]): number {
  const klara = new Set(framsteg.filter((f) => f.klar_at).map((f) => f.modul_slug));
  return obligatoriska(moduler).filter((m) => klara.has(m.slug)).length;
}

// ---------------------------------------------------------------------------
// Validering av frontmatter
// ---------------------------------------------------------------------------

/**
 * Kontrollerar och tolkar frontmattern ur en MDX-fil. Kastar med ett
 * begripligt fel om något är fel — hellre ett byggfel än ett quiz som
 * rättar fel i produktion.
 */
export function tolkaFrontmatter(slug: string, fm: unknown): Modulinfo {
  const fel = (text: string) => new Error(`content/utbildning, modul "${slug}": ${text}`);
  if (typeof fm !== "object" || fm === null) throw fel("frontmatter saknas");
  const f = fm as Record<string, unknown>;

  const text = (namn: string): string => {
    const v = f[namn];
    if (typeof v !== "string" || !v.trim()) throw fel(`${namn} måste vara en text`);
    return v.trim();
  };
  const flagga = (namn: string, standard: boolean): boolean => {
    const v = f[namn];
    if (v === undefined) return standard;
    if (typeof v !== "boolean") throw fel(`${namn} måste vara true eller false`);
    return v;
  };

  const ordning = f.ordning;
  if (typeof ordning !== "number" || !Number.isInteger(ordning)) throw fel("ordning måste vara ett heltal");

  const avslut = f.avslut ?? "quiz";
  if (avslut !== "quiz" && avslut !== "publicering") throw fel('avslut måste vara "quiz" eller "publicering"');

  const kallor = f.kallor ?? [];
  if (!Array.isArray(kallor) || kallor.some((k) => typeof k !== "string")) {
    throw fel("kallor måste vara en lista med texter");
  }

  const utkast = flagga("utkast", true);
  const quizRa = f.quiz ?? [];
  if (!Array.isArray(quizRa)) throw fel("quiz måste vara en lista");

  const quiz: Quizfraga[] = quizRa.map((q, i) => {
    const nr = `quiz fråga ${i + 1}`;
    if (typeof q !== "object" || q === null) throw fel(`${nr} är ogiltig`);
    const { fraga, alternativ, ratt, forklaring } = q as Record<string, unknown>;
    if (typeof fraga !== "string" || !fraga.trim()) throw fel(`${nr}: fraga saknas`);
    if (!Array.isArray(alternativ) || alternativ.length < 2 || alternativ.some((a) => typeof a !== "string")) {
      throw fel(`${nr}: alternativ måste vara minst två texter`);
    }
    // I filen räknas rätt svar från 1, som man läser listan.
    if (typeof ratt !== "number" || !Number.isInteger(ratt) || ratt < 1 || ratt > alternativ.length) {
      throw fel(`${nr}: ratt måste vara ett nummer mellan 1 och ${alternativ.length}`);
    }
    if (typeof forklaring !== "string" || !forklaring.trim()) throw fel(`${nr}: forklaring saknas`);
    return { fraga: fraga.trim(), alternativ: alternativ as string[], ratt: ratt - 1, forklaring: forklaring.trim() };
  });

  // Specen: modul 1–6 avslutas med 3–5 frågor. Utkast får sakna quiz
  // medan de skrivs, men en publicerad quizmodul måste ha ett.
  if (avslut === "quiz" && !utkast && (quiz.length < 3 || quiz.length > 5)) {
    throw fel(`en publicerad quizmodul ska ha 3–5 frågor, har ${quiz.length}`);
  }

  return {
    slug,
    titel: text("titel"),
    ordning,
    sammanfattning: text("sammanfattning"),
    utkast,
    fordjupning: flagga("fordjupning", false),
    avslut,
    kallor: kallor as string[],
    quiz,
  };
}
