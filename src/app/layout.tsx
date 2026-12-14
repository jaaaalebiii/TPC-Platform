import "@fontsource-variable/space-grotesk/index.css";
import "@fontsource/instrument-serif/latin-400.css";
import "@fontsource/instrument-serif/latin-400-italic.css";
import "./globals.css";
import logo from "../../branding/tpc-logo.webp";
export const metadata = {
  title: { default: "TPC — The Photography Club", template: "%s · TPC" },
  icons: { icon: logo.src },
  robots: { index: false, follow: false },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a className="skip" href="#main">
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
