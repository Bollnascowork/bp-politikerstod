import type { MDXContent } from "mdx/types";

import type { Profil } from "@/lib/types";
import { kanRedigera } from "@/lib/auth";
import { tolkaFrontmatter, type Modulinfo } from "@/lib/utbildning/regler";

import Exempel, { frontmatter as fmExempel } from "@/content/utbildning/00-exempel-sa-fungerar-utbildningen.mdx";
import VilkaViAr, { frontmatter as fm01 } from "@/content/utbildning/01-vilka-vi-ar.mdx";
import Kretsloppet, { frontmatter as fm02 } from "@/content/utbildning/02-kretsloppet-och-vision-30000.mdx";
import Majoritetsprogrammet, { frontmatter as fm03 } from "@/content/utbildning/03-majoritetsprogrammet.mdx";
import Politikerskolan, { frontmatter as fm04 } from "@/content/utbildning/04-politikerskolan.mdx";
import StyraIMajoritet, { frontmatter as fm05 } from "@/content/utbildning/05-att-styra-i-majoritet.mdx";
import Kommunicera, { frontmatter as fm06 } from "@/content/utbildning/06-att-kommunicera.mdx";
import ForstaPublicering, { frontmatter as fm07 } from "@/content/utbildning/07-din-forsta-publicering.mdx";
import Argumenten, { frontmatter as fm20 } from "@/content/utbildning/20-argumenten.mdx";
import Valjargrupperna, { frontmatter as fm21 } from "@/content/utbildning/21-valjargrupperna.mdx";

export type Modul = Modulinfo & { Innehall: MDXContent };

/**
 * Alla utbildningsmoduler. En ny modul läggs till genom en ny MDX-fil i
 * content/utbildning/ och en rad här. Slugen är det som sparas i
 * databasen (utbildning_framsteg.modul_slug) och får aldrig bytas för en
 * publicerad modul — då tappar alla sina framsteg i den.
 *
 * Frontmattern valideras när modulen laddas. Ett fel i en MDX-fil ger
 * alltså ett byggfel, inte ett quiz som rättar fel.
 */
const REGISTER: [slug: string, Innehall: MDXContent, frontmatter: unknown][] = [
  ["exempel", Exempel, fmExempel],
  ["vilka-vi-ar", VilkaViAr, fm01],
  ["kretsloppet-och-vision-30000", Kretsloppet, fm02],
  ["majoritetsprogrammet", Majoritetsprogrammet, fm03],
  ["politikerskolan", Politikerskolan, fm04],
  ["att-styra-i-majoritet", StyraIMajoritet, fm05],
  ["att-kommunicera", Kommunicera, fm06],
  ["din-forsta-publicering", ForstaPublicering, fm07],
  ["argumenten", Argumenten, fm20],
  ["valjargrupperna", Valjargrupperna, fm21],
];

const efterOrdning = (a: Modulinfo, b: Modulinfo) => a.ordning - b.ordning;

export const MODULER: Modul[] = REGISTER.map(([slug, Innehall, fm]) => ({
  ...tolkaFrontmatter(slug, fm),
  Innehall,
})).sort(efterOrdning);

/** Modulerna utan innehåll, för regelfunktionerna. */
export const MODULINFO: Modulinfo[] = REGISTER.map(([slug, , fm]) =>
  tolkaFrontmatter(slug, fm),
).sort(efterOrdning);

/** Utkast syns bara för den som får redigera (admin, gruppledare). */
export function synligaModuler(profil: Profil): Modul[] {
  return kanRedigera(profil) ? MODULER : MODULER.filter((m) => !m.utkast);
}

/** Modulen med given slug, om den är synlig för profilen. */
export function hittaModul(profil: Profil, slug: string): Modul | null {
  return synligaModuler(profil).find((m) => m.slug === slug) ?? null;
}
