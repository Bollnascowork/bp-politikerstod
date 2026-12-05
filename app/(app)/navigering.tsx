"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { arAktiv, type NavPost } from "@/lib/nav";

/**
 * Navigering. Ligger som en flik-rad längst ner på mobil, där tummen når
 * den — merparten av användningen sker på telefon före eller under möte.
 * På större skärmar flyttar den upp i sidhuvudet.
 */
export function Navigering({ poster }: { poster: NavPost[] }) {
  const pathname = usePathname();

  if (poster.length === 0) return null;

  return (
    <nav
      aria-label="Huvudmeny"
      className="fixed inset-x-0 bottom-0 z-10 border-t border-bp-dis bg-white/95 backdrop-blur sm:static sm:border-t-0 sm:bg-transparent sm:backdrop-blur-none"
    >
      <ul className="mx-auto flex max-w-3xl items-stretch gap-1 px-2 py-1 sm:px-0 sm:py-0">
        {poster.map((post) => {
          const aktiv = arAktiv(post.href, pathname);
          return (
            <li key={post.href} className="flex-1 sm:flex-none">
              <Link
                href={post.href}
                aria-current={aktiv ? "page" : undefined}
                className={[
                  "block rounded-lg px-3 py-2.5 text-center text-sm font-medium transition sm:text-left",
                  aktiv
                    ? "bg-bp-plommon text-white"
                    : "text-neutral-600 hover:bg-neutral-100",
                ].join(" ")}
              >
                {post.etikett}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
