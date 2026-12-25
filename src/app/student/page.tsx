import { Preview } from "@/components/Preview";
import { PhotoFeed } from "@/components/PhotoFeed";
import type { Query } from "@/server/photo-data";
import { editorial } from "@/server/editorial";
import { requireAccount } from "@/server/access";
import styles from "./discover.module.css";
const title = "Discover";
export const metadata = { title: title + " · Student community" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Query>;
}) {
  await requireAccount("student");
  const { announcements } = await editorial("campus");
  return (
    <Preview area="student" title={title} live className={styles.discover ?? ""}>
      <header className={styles.communityIntro}>
        <span>STUDENT COMMUNITY / PHOTOGRAPHS</span>
        <p>A closer view of photographs shared with the campus community.</p>
      </header>
      {announcements.length > 0 && (
        <section aria-label="Announcements" className={styles.announcements}>
          <h2>Club announcements</h2>
          {announcements.slice(0, 20).map((item) => (
            <article key={item.id}>
              <h3>{item.title}</h3>
              <p>{item.body}</p>
            </article>
          ))}
        </section>
      )}
      <section className={styles.communityCollection} aria-label="Community photographs">
        <div className={styles.collectionHeading}>
          <span>THE CAMPUS CONTACT SHEET</span>
          <p>Natural frames, titles and the member who shared them.</p>
        </div>
        <PhotoFeed base="/student" query={await searchParams} community />
      </section>
    </Preview>
  );
}
