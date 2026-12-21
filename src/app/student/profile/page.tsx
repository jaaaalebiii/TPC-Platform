import Link from "next/link";
import { ProfileForm } from "@/components/IdentityForms";
import { PhotoFeed } from "@/components/PhotoFeed";
import { Avatar } from "@/components/Avatar";
import { ownProfile, requireAccount } from "@/server/access";
import type { Query } from "@/server/photo-data";
export const metadata = { title: "Profile" };
export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  const member = await requireAccount("student", true);
  const profile = await ownProfile();
  return (
    <div className="wrap space">
      <p className="tag">Student community · {member.title}</p>
      {profile ? <>
        <div className="portfolio-heading"><Avatar username={profile.username} name={profile.display_name} size="medium" /><h1>{profile.display_name}</h1></div>
        <p>@{profile.username} · {profile.visibility === "private" ? "Private profile" : profile.visibility === "campus" ? "Campus profile" : "Public profile"}</p>
        <div className="button-row"><Link className="cta" href="/student/profile/edit">Edit profile and picture</Link><Link href={`/people/${profile.username}`}>View profile link</Link></div>
        {profile.bio && <p className="prose">{profile.bio}</p>}
        <h2>Your portfolio</h2>
        <PhotoFeed base="/student/profile" query={await searchParams} username={profile.username} />
      </> : <ProfileForm profile={null} />}
    </div>
  );
}
