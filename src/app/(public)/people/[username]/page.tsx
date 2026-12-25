import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/Avatar";
import { PhotoFeed } from "@/components/PhotoFeed";
import type { Query } from "@/server/photo-data";
import type { Route } from "next";
import { visibleProfile } from "@/server/access";
import styles from "@/components/MemberProfile.module.css";

export const metadata = { title: "Photographer" };

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ username: string }>;
  searchParams: Promise<Query>;
}) {
  const person = await visibleProfile((await params).username);
  if (!person) notFound();

  return (
    <article className={styles.publicPage}>
      <div className={styles.content}>
        <header className={styles.profileHeader}>
          <div className={styles.masthead}>
            <span>TPC / PHOTOGRAPHER</span>
            <Link href="/explore" className={styles.exploreLink}>
              Explore photographs <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </div>

          <div className={styles.identity}>
            <div className={styles.identityMain}>
              <span className={styles.avatarFrame} data-testid="profile-avatar">
                <Avatar
                  username={person.username}
                  name={person.display_name}
                  size="medium"
                />
              </span>
              <div className={styles.nameBlock}>
                <p className={styles.username}>@{person.username}</p>
                <h1>{person.display_name}</h1>
              </div>
            </div>

            <div className={styles.profileDetails}>
              {person.bio && <p className={styles.bio}>{person.bio}</p>}
              {person.interests && (
                <div className={styles.interests}>
                  <span>Photographic interests</span>
                  <p>{person.interests}</p>
                </div>
              )}
              {(person.instagram || person.website) && (
                <nav className={styles.socialLinks} aria-label="Public links">
                  {person.instagram && (
                    <a
                      href={`https://www.instagram.com/${person.instagram}/`}
                      rel="noreferrer nofollow"
                    >
                      Instagram <ArrowUpRight size={15} aria-hidden="true" />
                    </a>
                  )}
                  {person.website && (
                    <a href={person.website} rel="noreferrer nofollow">
                      Website <ArrowUpRight size={15} aria-hidden="true" />
                    </a>
                  )}
                </nav>
              )}
            </div>
          </div>
        </header>

        <section className={styles.portfolio} aria-labelledby="portfolio-title">
          <div className={styles.portfolioHeading}>
            <div>
              <p className={styles.eyebrow}>Personal selection / @{person.username}</p>
              <h2 id="portfolio-title">Photographs by {person.display_name}</h2>
            </div>
          </div>
          <PhotoFeed
            base={`/people/${person.username}` as Route}
            query={await searchParams}
            username={person.username}
            editorial
          />
        </section>
      </div>
    </article>
  );
}
