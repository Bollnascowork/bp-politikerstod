import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // pdfjs laddar sin worker och sina teckensnittsfiler via dynamisk import
  // och fs vid körning. Buntas paketet in går de sökvägarna sönder.
  serverExternalPackages: ["pdfjs-dist"],
  experimental: {
    serverActions: {
      // En KS-kallelse kan vara flera hundra sidor. Standardgränsen på 1 MB
      // stoppar i princip alla riktiga kommunhandlingar.
      bodySizeLimit: "25mb",
    },
  },
};

export default nextConfig;
