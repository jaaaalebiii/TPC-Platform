import type { NextConfig } from "next";
const config: NextConfig = {
  typedRoutes: true,
  devIndicators: false,
  poweredByHeader: false,
  images: { unoptimized: true, localPatterns: [], remotePatterns: [] },
  serverExternalPackages: ["exifr"],
};
export default config;
