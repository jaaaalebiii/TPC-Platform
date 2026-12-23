import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { approvedMember, curatedMembers } from "@/content/members";
import { MembersHoneycomb } from "./MembersHoneycomb";
import styles from "./members.module.css";

export const metadata = { title: "Our Collective · Public site" };

export default function MembersPage() {
  const members = curatedMembers.map(approvedMember);

  return (
    <article className={styles.page}>
      <header className={styles.hero}>
        <div className={styles.masthead}>
          <span>TPC / THE COLLECTIVE</span>
          <span>Symbiosis Institute of Technology · Pune</span>
        </div>
        <p className={styles.eyebrow}>A community looking together</p>
        <h1>The people behind the lens.</h1>
        <p className={styles.intro}>
          Photography is a way to meet a place, a moment and one another. This
          is the committee named in TPC’s current preview, with room for more
          perspectives as members choose to be featured.
        </p>
        <span className={styles.issueMark}>PEOPLE / PLACE / PERSPECTIVE</span>
      </header>

      <section className={styles.collective} aria-labelledby="collective-title">
        <div className={styles.sectionHeading}>
          <div>
            <p className={styles.eyebrow}>The current committee preview</p>
            <h2 id="collective-title">A collective, <em>in progress.</em></h2>
          </div>
          <p className={styles.instruction}>
            Select a hexagon to turn it over. Portraits and personal links appear
            only when approved for public display.
          </p>
        </div>

        <MembersHoneycomb members={members} />

        <p className={styles.privacyNote}>
          Names and roles here are curated preview content. This page does not
          use the beta access list or query private member accounts.
        </p>
      </section>

      <footer className={styles.closing}>
        <p className={styles.eyebrow}>See where the photographs lead</p>
        <h2>Every perspective belongs <em>in the frame.</em></h2>
        <div className={styles.links}>
          <Link href="/explore">Explore photographs <ArrowUpRight size={17} aria-hidden="true" /></Link>
          <Link href="/about">About the club <ArrowUpRight size={17} aria-hidden="true" /></Link>
        </div>
      </footer>
    </article>
  );
}
