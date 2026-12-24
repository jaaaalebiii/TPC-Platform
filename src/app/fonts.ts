import localFont from "next/font/local";

export const tpcDisplay = localFont({
  src: "./fonts/bricolage-grotesque.woff2",
  variable: "--font-tpc-display",
  display: "swap",
  weight: "200 800",
  fallback: ["Trebuchet MS", "Arial", "sans-serif"],
});

export const tpcBody = localFont({
  src: "./fonts/ibm-plex-sans.woff2",
  variable: "--font-tpc-body",
  display: "swap",
  weight: "100 700",
  fallback: ["Arial", "sans-serif"],
});

export const tpcEditorial = localFont({
  src: "./fonts/newsreader.woff2",
  variable: "--font-tpc-editorial",
  display: "swap",
  weight: "200 800",
  preload: false,
  fallback: ["Georgia", "serif"],
});

export const tpcMetadata = localFont({
  src: "./fonts/ibm-plex-mono.woff2",
  variable: "--font-tpc-meta",
  display: "swap",
  weight: "400",
  preload: false,
  fallback: ["SFMono-Regular", "Consolas", "monospace"],
});
