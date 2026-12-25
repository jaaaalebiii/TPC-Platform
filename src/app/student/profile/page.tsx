import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { ProfileForm } from "@/components/IdentityForms";
import { PhotoFeed } from "@/components/PhotoFeed";
import { Avatar } from "@/components/Avatar";
import { ProfileOnboardingViewfinder } from "@/components/ProfileOnboardingViewfinder";
import { ownProfile, requireAccount } from "@/server/access";
import type { Query } from "@/server/photo-data";
import styles from "@/components/MemberProfile.module.css";
import {
  localDesignReferences,
  localReferencePreviewEnabled,
} from "@/server/local-design-references";

export const metadata = { title: "Profile" };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Query>;
}) {
  const member = await requireAccount("student", true);
  const profile = await ownProfile();
  const cameraReference = localReferencePreviewEnabled()
    ? localDesignReferences.find((reference) => reference.id === "05")
    : undefined;

  return (
    <article className={styles.ownerPage}>
      <div className={styles.ownerContent}>
        <p className={styles.ownerKicker}>Student community / {member.title}</p>
        {profile ? (
          <>
            <header className={styles.ownerHeader}>
              <div className={`portfolio-heading ${styles.ownerHeading}`}>
                <Avatar
                  username={profile.username}
                  name={profile.display_name}
                  size="medium"
                />
                <div>
                  <p className={styles.ownerHandle}>@{profile.username}</p>
                  <h1>{profile.display_name}</h1>
                </div>
              </div>
              <div className={styles.ownerDetails}>
                <span className={styles.visibility}>
                  {profile.visibility === "private"
                    ? "Private profile"
                    : profile.visibility === "campus"
                      ? "Campus profile"
                      : "Public profile"}
                </span>
                {profile.bio && <p className={styles.ownerBio}>{profile.bio}</p>}
                <nav className={styles.ownerActions} aria-label="Profile actions">
                  <Link href="/student/profile/edit">Edit profile and picture</Link>
                  <Link href={`/people/${profile.username}`}>
                    View profile <ArrowUpRight size={15} aria-hidden="true" />
                  </Link>
                </nav>
              </div>
            </header>

            <section className={styles.ownerPortfolio} aria-labelledby="owner-portfolio-title">
              <div className={styles.ownerPortfolioHeading}>
                <h2 id="owner-portfolio-title">Your portfolio</h2>
                <span>@{profile.username}</span>
              </div>
              <PhotoFeed
                base="/student/profile"
                query={await searchParams}
                username={profile.username}
                editorial
              />
            </section>
          </>
        ) : (
          <section className={styles.onboarding} aria-label="Create your TPC profile">
            <div className={styles.onboardingForm}>
              <p className={styles.onboardingEyebrow}>TPC / YOUR FIRST FRAME</p>
              <p className={styles.onboardingIntro}>
                Set up the profile details you want members to see, then choose its visibility.
              </p>
              <div className={styles.onboardingFormPanel}>
                <ProfileForm profile={null} />
              </div>
            </div>

            <ProfileOnboardingViewfinder reference={cameraReference} />
          </section>
        )}
      </div>
    </article>
  );
}
