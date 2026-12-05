import type { UserRole } from "@/lib/types";

export type NavPost = {
  href: string;
  etikett: string;
  /** Utelämnad = synlig för alla roller. */
  roller?: UserRole[];
};

/**
 * Navigeringen i appskalet. Poster läggs till allteftersom vyerna byggs —
 * hellre en kort meny än länkar som leder till 404.
 */
export const NAV: NavPost[] = [
  { href: "/chatt", etikett: "Fråga" },
  { href: "/", etikett: "Start" },
  { href: "/utbildning", etikett: "Utbildning" },
  { href: "/admin/dokument", etikett: "Dokument", roller: ["admin"] },
];

export function synligNav(roll: UserRole): NavPost[] {
  return NAV.filter((post) => !post.roller || post.roller.includes(roll));
}

/** Aktiv post = exakt träff, eller prefixträff för undersidor. */
export function arAktiv(href: string, pathname: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}
