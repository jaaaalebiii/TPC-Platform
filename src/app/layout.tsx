import "./globals.css";
import { tpcBody, tpcDisplay, tpcEditorial, tpcMetadata } from "./fonts";
import logo from "../../branding/tpc-logo.webp";
export const metadata = {
  title: { default: "TPC — The Photography Club", template: "%s · TPC" },
  icons: { icon: logo.src },
  robots: { index: false, follow: false },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${tpcDisplay.variable} ${tpcBody.variable} ${tpcEditorial.variable} ${tpcMetadata.variable}`}
    >
      <body>
        <a className="skip" href="#main">
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
