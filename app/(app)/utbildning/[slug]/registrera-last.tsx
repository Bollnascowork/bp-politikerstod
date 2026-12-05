"use client";

import { useEffect } from "react";

import { registreraLast } from "../actions";

/**
 * Registrerar att modulen öppnats. Görs från klienten efter rendering i
 * stället för i serverkomponenten, så att sidvisningen inte har en
 * skrivande sidoeffekt (och inte körs vid förhämtning av länkar).
 */
export function RegistreraLast({ slug }: { slug: string }) {
  useEffect(() => {
    void registreraLast(slug);
  }, [slug]);

  return null;
}
