import Link from "next/link";
import { ProfileForm } from "@/components/IdentityForms";
import { ownProfile, requireAccount } from "@/server/access";
export const metadata = { title: "Profile" };
export default async function Page() {
  const member = await requireAccount("student", true);
  const profile = await ownProfile();
  return (
    <div className="wrap space">
      <p className="tag">Student community · {member.title}</p>
      <h1>Profile</h1>
      {profile && (
        <Link className="text-link" href={`/people/${profile.username}`}>
          View profile
        </Link>
      )}
      <ProfileForm profile={profile ?? null} />
      <small>Member ID · {member.id}</small>
    </div>
  );
}
