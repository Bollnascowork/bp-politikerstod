import { createServerClient } from "@supabase/ssr";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/**
 * Proxy (hette middleware före Next 16).
 *
 * Två uppgifter:
 *  1. Refresha Supabase-sessionen och skriva tillbaka cookies, så att
 *     server components längre in aldrig ser en utgången session.
 *  2. Grovsortera bort utloggade besökare från skyddade sidor.
 *
 * Punkt 2 är en optimering, inte skyddet. Varje skyddad sida och route
 * handler gör sin egen kontroll via `kravInloggad()` — proxyn kan köras
 * på en CDN-nod och ska inte vara enda grinden.
 */

/** Vägar som inte kräver inloggning. Prefixmatchning. */
const PUBLIKA_VAGAR = [
  "/login",
  "/auth",
  // Ingest-workern anropas av Vercel Cron utan cookies och auktoriserar
  // sig själv med CRON_SECRET.
  "/api/ingest",
];

function arPublik(pathname: string): boolean {
  if (pathname === "/") return true;
  return PUBLIKA_VAGAR.some(
    (vag) => pathname === vag || pathname.startsWith(`${vag}/`),
  );
}

export async function proxy(request: NextRequest) {
  // En inloggningslänk som hamnat på fel väg skickas vidare till
  // bekräftelsesidan. Det händer när Supabase inte godkänner
  // `/auth/confirm` som redirect-URL och faller tillbaka på Site URL:
  // mejlets `{{ .RedirectTo }}` blir då appens rot, och roten skickar
  // utloggade till /login, där token_hash tappas. Ofarligt: sidan
  // /auth/confirm visar bara en knapp och löser aldrig in token vid GET.
  if (
    request.nextUrl.searchParams.has("token_hash") &&
    request.nextUrl.pathname !== "/auth/confirm"
  ) {
    const bekrafta = request.nextUrl.clone();
    bekrafta.pathname = "/auth/confirm";
    return NextResponse.redirect(bekrafta);
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
          // Svar som sätter auth-cookies får aldrig cachas av CDN.
          for (const [nyckel, varde] of Object.entries(headers)) {
            response.headers.set(nyckel, varde);
          }
        },
      },
    },
  );

  // getUser() validerar token mot Supabase och triggar refresh vid behov.
  // getSession() räcker inte — den läser bara cookien utan att verifiera.
  const {
    data: { user },
    error: authFel,
  } = await supabase.auth.getUser();

  // TILLFÄLLIG DIAGNOS: tas bort när inloggningsfelet på Vercel är löst.
  const diagnos =
    authFel && authFel.name !== "AuthSessionMissingError"
      ? `${authFel.name}|${authFel.status ?? ""}|${authFel.message}`.slice(0, 200)
      : null;
  if (diagnos) console.error("[proxy] getUser:", diagnos);
  const nyckel = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(nyckel));
  const fingeravtryck = [
    `len=${nyckel.length}`,
    `trim=${nyckel.trim().length}`,
    `start=${nyckel.slice(0, 3)}`,
    `hash=${[...new Uint8Array(digest)].slice(0, 6).map((b) => b.toString(16).padStart(2, "0")).join("")}`,
    `url=${(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").length}`,
  ].join(",");

  const { pathname } = request.nextUrl;

  if (!user && !arPublik(pathname)) {
    // API-rutter ska svara, inte redirecta. En fetch följer redirecten
    // och får en HTML-sida tillbaka där anroparen väntar sig JSON — ett
    // fel som yttrar sig som obegripliga parsningsfel i klienten.
    if (pathname.startsWith("/api/")) {
      return Response.json({ fel: "Ej behörig" }, { status: 401 });
    }

    const inloggning = request.nextUrl.clone();
    inloggning.pathname = "/login";
    inloggning.search = "";
    if (pathname !== "/") {
      inloggning.searchParams.set("nasta", pathname + request.nextUrl.search);
    }

    const omdirigering = NextResponse.redirect(inloggning);
    if (diagnos) {
      omdirigering.headers.set("x-bp-diagnos", encodeURIComponent(diagnos));
      omdirigering.headers.set("x-bp-nyckel", fingeravtryck);
    }
    // Ta med eventuellt refreshade cookies, annars tappas sessionen.
    for (const cookie of response.cookies.getAll()) {
      omdirigering.cookies.set(cookie);
    }
    return omdirigering;
  }

  return response;
}

export const config = {
  matcher: [
    /*
     * Kör på allt utom:
     *  - _next/static och _next/image (byggda tillgångar)
     *  - favicon och bildfiler i public/
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
