import createMDX from "@next/mdx";
import type { NextConfig } from "next";

const PDFJS_FILER = [
  "./node_modules/pdfjs-dist/package.json",
  "./node_modules/pdfjs-dist/legacy/build/**/*",
  "./node_modules/pdfjs-dist/standard_fonts/**/*",
  "./node_modules/pdfjs-dist/cmaps/**/*",
  // pdfjs 5 skapar ett DOMMatrix redan när modulen laddas, och Node har
  // inget. pdfjs hämtar det ur @napi-rs/canvas via en dynamisk require,
  // som filspårningen inte ser. På Vercel installeras linux-varianten
  // (canvas-linux-x64-gnu) av npm. Globben fångar den plattform som finns.
  "./node_modules/@napi-rs/canvas/**/*",
  "./node_modules/@napi-rs/canvas-*/**/*",
];

const nextConfig: NextConfig = {
  // pdfjs laddar sin worker och sina teckensnittsfiler via dynamisk import
  // och fs vid körning. Buntas paketet in går de sökvägarna sönder.
  serverExternalPackages: ["pdfjs-dist", "@napi-rs/canvas"],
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

// Utbildningsmodulerna i content/utbildning/ är MDX med metadata och quiz
// i frontmatter (kravspec-portal §5). Pluginnamnen anges som strängar för
// att fungera med Turbopack. remark-mdx-frontmatter gör frontmattern
// tillgänglig som exporten `frontmatter`.
const withMDX = createMDX({
  options: {
    remarkPlugins: [
      "remark-frontmatter",
      ["remark-mdx-frontmatter", { name: "frontmatter" }],
    ],
  },
});

export default withMDX(nextConfig);
