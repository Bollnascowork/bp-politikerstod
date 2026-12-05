import type { NextConfig } from "next";

const PDFJS_FILER = [
  "./node_modules/pdfjs-dist/package.json",
  "./node_modules/pdfjs-dist/legacy/build/**/*",
  "./node_modules/pdfjs-dist/standard_fonts/**/*",
  "./node_modules/pdfjs-dist/cmaps/**/*",
];

const nextConfig: NextConfig = {
  // pdfjs laddar sin worker och sina teckensnittsfiler via dynamisk import
  // och fs vid körning. Buntas paketet in går de sökvägarna sönder.
  serverExternalPackages: ["pdfjs-dist"],
  // pdfjs läser teckensnitt, teckentabeller och sin worker från disk vid
  // körning. Filspårningen hittar inte sådana sökvägar, så på Vercel saknas
  // filerna om de inte tas med uttryckligen. Gäller båda vägarna in i
  // ingest-kön: cron-rutten och knappen i admin.
  outputFileTracingIncludes: {
    "/api/ingest": PDFJS_FILER,
    "/admin/dokument": PDFJS_FILER,
  },
  experimental: {
    serverActions: {
      // En KS-kallelse kan vara flera hundra sidor. Standardgränsen på 1 MB
      // stoppar i princip alla riktiga kommunhandlingar.
      bodySizeLimit: "25mb",
    },
  },
};

export default nextConfig;
