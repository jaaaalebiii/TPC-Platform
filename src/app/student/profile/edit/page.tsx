import Link from "next/link";
import { redirect } from "next/navigation";
import { ProfileForm } from "@/components/IdentityForms";
import { AvatarEditor } from "@/components/AvatarEditor";
import { ownProfile, requireAccount } from "@/server/access";

export const metadata = { title: "Edit profile" };
export default async function Page() {
  await requireAccount("student", true);
  const profile = await ownProfile();
  if (!profile) redirect("/student/profile");
  return <div className="wrap space">
    <p className="tag">Student community · Profile</p>
    <Link href="/student/profile">← Back to portfolio</Link>
    <h1>Edit profile</h1>
    <AvatarEditor username={profile.username} name={profile.display_name} />
    <ProfileForm profile={profile} />
  </div>;
}
