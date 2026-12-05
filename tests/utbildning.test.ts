/**
 * Enhetstester för reglerna i BP-körkortet. Ingen databas.
 *
 *   npx vitest run tests/utbildning.test.ts
 */
import { describe, expect, it } from "vitest";

import {
  antalKlara,
  arGodkand,
  harKlaratKorkort,
  raknaPoang,
  tolkaFrontmatter,
  type Framsteg,
  type Modulinfo,
  type Quizfraga,
} from "../lib/utbildning/regler";

const fraga = (ratt: number): Quizfraga => ({ fraga: "?", alternativ: ["a", "b", "c"], ratt, forklaring: "x" });

function modul(slug: string, over: Partial<Modulinfo> = {}): Modulinfo {
  return {
    slug,
    titel: slug,
    ordning: 1,
    sammanfattning: "",
    utkast: false,
    fordjupning: false,
    avslut: "quiz",
    kallor: [],
    quiz: [],
    ...over,
  };
}

const klar = (slug: string): Framsteg => ({ modul_slug: slug, last_at: "x", quiz_poang: 100, klar_at: "x" });

describe("raknaPoang och arGodkand", () => {
  const quiz = [fraga(0), fraga(1), fraga(2), fraga(0), fraga(1)];

  it("räknar andel rätt i procent", () => {
    expect(raknaPoang(quiz, [0, 1, 2, 0, 1])).toBe(100);
    expect(raknaPoang(quiz, [0, 1, 2, 0, 0])).toBe(80);
    expect(raknaPoang(quiz, [0, 1, 2, 1, 0])).toBe(60);
  });

  it("räknar obesvarade frågor som fel", () => {
    expect(raknaPoang(quiz, [0, 1])).toBe(40);
  });

  it("avrundar nedåt, så att 3 av 4 (75 %) inte blir godkänt", () => {
    const fyra = [fraga(0), fraga(0), fraga(0), fraga(0)];
    expect(raknaPoang(fyra, [0, 0, 0, 1])).toBe(75);
    expect(arGodkand(75)).toBe(false);
  });

  it("80 procent är godkänt, 79 är det inte", () => {
    expect(arGodkand(80)).toBe(true);
    expect(arGodkand(79)).toBe(false);
  });

  it("2 av 3 (66 %) är inte godkänt, 3 av 3 är det", () => {
    const tre = [fraga(0), fraga(0), fraga(0)];
    expect(arGodkand(raknaPoang(tre, [0, 0, 1]))).toBe(false);
    expect(arGodkand(raknaPoang(tre, [0, 0, 0]))).toBe(true);
  });
});

describe("harKlaratKorkort", () => {
  const moduler = [modul("a"), modul("b"), modul("fordjupning", { fordjupning: true })];

  it("kräver alla obligatoriska moduler, men inte fördjupning", () => {
    expect(harKlaratKorkort(moduler, [klar("a")])).toBe(false);
    expect(harKlaratKorkort(moduler, [klar("a"), klar("b")])).toBe(true);
  });

  it("räknar inte påbörjade moduler som klara", () => {
    const pabörjad: Framsteg = { modul_slug: "b", last_at: "x", quiz_poang: 60, klar_at: null };
    expect(harKlaratKorkort(moduler, [klar("a"), pabörjad])).toBe(false);
  });

  it("delar inte ut körkort så länge en obligatorisk modul är utkast", () => {
    const medUtkast = [modul("a"), modul("b", { utkast: true })];
    expect(harKlaratKorkort(medUtkast, [klar("a"), klar("b")])).toBe(false);
  });

  it("delar inte ut körkort när det inte finns några obligatoriska moduler", () => {
    expect(harKlaratKorkort([modul("f", { fordjupning: true })], [klar("f")])).toBe(false);
  });

  it("antalKlara räknar bara obligatoriska", () => {
    expect(antalKlara(moduler, [klar("a"), klar("fordjupning")])).toBe(1);
  });
});

describe("tolkaFrontmatter", () => {
  const giltig = {
    titel: "Titel",
    ordning: 1,
    sammanfattning: "Sammanfattning",
    utkast: false,
    quiz: [
      { fraga: "F1", alternativ: ["a", "b"], ratt: 2, forklaring: "x" },
      { fraga: "F2", alternativ: ["a", "b"], ratt: 1, forklaring: "x" },
      { fraga: "F3", alternativ: ["a", "b"], ratt: 1, forklaring: "x" },
    ],
  };

  it("räknar om rätt svar från 1-baserat i filen till 0-baserat", () => {
    const m = tolkaFrontmatter("m", giltig);
    expect(m.quiz[0].ratt).toBe(1);
    expect(m.quiz[1].ratt).toBe(0);
  });

  it("är utkast om inget annat anges", () => {
    const { utkast: _, ...utan } = giltig;
    expect(tolkaFrontmatter("m", utan).utkast).toBe(true);
  });

  it("stoppar ett rätt svar utanför alternativen", () => {
    const fel = { ...giltig, quiz: [{ fraga: "F", alternativ: ["a", "b"], ratt: 3, forklaring: "x" }] };
    expect(() => tolkaFrontmatter("m", fel)).toThrow(/ratt måste vara ett nummer mellan 1 och 2/);
  });

  it("stoppar en publicerad quizmodul med för få frågor", () => {
    expect(() => tolkaFrontmatter("m", { ...giltig, quiz: giltig.quiz.slice(0, 2) })).toThrow(/3–5 frågor/);
  });

  it("tillåter ett utkast utan quiz", () => {
    expect(tolkaFrontmatter("m", { ...giltig, utkast: true, quiz: [] }).quiz).toEqual([]);
  });

  it("stoppar saknad titel", () => {
    expect(() => tolkaFrontmatter("m", { ...giltig, titel: "" })).toThrow(/titel/);
  });
});
