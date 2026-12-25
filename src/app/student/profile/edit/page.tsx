import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ProfileForm } from "@/components/IdentityForms";
import { AvatarEditor } from "@/components/AvatarEditor";
import { ownProfile, requireAccount } from "@/server/access";
import styles from "@/components/MemberProfile.module.css";

export const metadata = { title: "Edit profile" };

export default async function Page() {
  await requireAccount("student", true);
  const profile = await ownProfile();
  if (!profile) redirect("/student/profile");

  return (
    <article className={styles.ownerEditPage}>
      <div className={styles.ownerEditContent}>
        <p className={styles.ownerKicker}>Student community / profile</p>
        <Link className={styles.editBack} href="/student/profile">
          <ArrowLeft size={16} aria-hidden="true" /> Back to portfolio
        </Link>
        <header className={styles.ownerEditHeading}>
          <p className={styles.eyebrow}>Your details and profile picture</p>
          <h1>Edit profile</h1>
          <p>Keep the details on your TPC profile current and choose who can see them.</p>
        </header>
        <div className={styles.formPanel}>
          <AvatarEditor username={profile.username} name={profile.display_name} />
        </div>
        <div className={styles.formPanel}>
          <ProfileForm profile={profile} showHeading={false} className={styles.profileEditorForm} />
        </div>
      </div>
    </article>
  );
}
