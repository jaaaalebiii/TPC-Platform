import type { Query } from "@/server/photo-data";
import { PhotoFeed } from "@/components/PhotoFeed";
import styles from "./explore.module.css";

export const metadata = { title: "Explore · Public site" };

export default async function ExplorePage({
  searchParams,
}: {
  searchParams: Promise<Query>;
}) {
  return (
    <article className={styles.page}>
      <div className={styles.content}>
        <header className={styles.intro}>
          <div className={styles.masthead}>
            <span>TPC / PUBLIC PHOTOGRAPHS</span>
            <span>Symbiosis Institute of Technology · Pune</span>
          </div>
          <p className={styles.eyebrow}>The public collection</p>
          <h1>Explore</h1>
          <p className={styles.description}>
            Photographs members have chosen to share publicly.
          </p>
        </header>
        <PhotoFeed
          base="/explore"
          query={await searchParams}
          publicOnly
          editorial
        />
      </div>
    </article>
  );
}
