import Image from "next/image";
import Link from "next/link";
import { type Area } from "@/routes";
import { Disclosure, Navigation } from "./Navigation";
import logo from "../../branding/tpc-logo.webp";
import { requireAccount, session } from "@/server/access";
import { logout } from "@/server/actions";
import { ownProfile } from "@/server/access";
import { Avatar } from "./Avatar";
import styles from "./CommitteeShell.module.css";
export async function Shell({
  area,
  children,
}: {
  area: Area;
  children: React.ReactNode;
}) {
  const account =
    area === "public"
      ? await session()
      : await requireAccount(area, area === "student");
  const nav = <Navigation area={area} signedIn={!!account} />;
  const profile = account ? await ownProfile() : null;
  return (
    <div className={`${area} ${area === "admin" ? styles.committee : ""}`}>
      <header className="site-header">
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
          {account && (
            <Disclosure label="Account" icon={<Avatar username={profile?.username} name={profile?.display_name} />}>
              <nav aria-label="Account navigation">
                <Link href="/">Public site</Link>
                <Link href="/student">Student community</Link>
                <Link href="/student/profile">My profile</Link>
                {account.admin && <Link href="/admin">Committee admin</Link>}
              </nav>
              <form action={logout}>
                <button type="submit">Sign out</button>
              </form>
            </Disclosure>
          )}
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
