import Image from "next/image";
import Link from "next/link";
import { areas, type Area } from "@/routes";
import { Disclosure, Navigation } from "./Navigation";
import logo from "../../branding/tpc-logo.webp";
export function Shell({
  area,

  children,
}: {
  area: Area;

  children: React.ReactNode;
}) {
  const nav = <Navigation area={area} />;
  return (
    <div className={area}>
      <header>
        <div className="wrap bar">
          <Link className="brand" href="/" aria-label="TPC home">
            <Image src={logo} alt="" width={52} height={52} unoptimized />
            <span>TPC</span>
          </Link>
          {area === "admin" ? (
            <strong>Committee admin</strong>
          ) : (
            <div className="primary">{nav}</div>
          )}
          <Disclosure label="Prototype">
            <nav aria-label="Preview spaces">
              {Object.values(areas).map(({ href, label }) => (
                <Link key={href} href={href}>
                  {label}
                </Link>
              ))}
            </nav>
          </Disclosure>
          {area !== "student" && (
            <div className="mobile">
              <Disclosure label="Menu">{nav}</Disclosure>
            </div>
          )}
        </div>
      </header>
      <div className="frame">
        {area === "admin" && <aside>{nav}</aside>}
        <main id="main" tabIndex={-1}>
          {children}
        </main>
      </div>
      <footer className="wrap">
        <span>TPC · SIT Pune</span>
        <span>Prototype · Synthetic data and imagery</span>
        <Link href="/">Back to home ↑</Link>
      </footer>
    </div>
  );
}
