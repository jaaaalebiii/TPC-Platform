import { visibleProfile } from "@/server/access";
import { notFound } from "next/navigation";
export const metadata = { title: "Photographer" };
export default async function Page({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const person = await visibleProfile((await params).username);
  if (!person) notFound();
  return (
    <div className="wrap space">
      <p className="tag">@{person.username}</p>
      <h1>{person.display_name}</h1>
      <div className="prose">
        <p>{person.bio}</p>
        {person.interests && (
          <>
            <h2>Photography interests</h2>
            <p>{person.interests}</p>
          </>
        )}
        <div className="flex flex-wrap gap-4">
          {person.instagram && (
            <a
              className="text-link"
              href={"https://www.instagram.com/" + person.instagram + "/"}
              rel="noreferrer nofollow"
            >
              Instagram
            </a>
          )}
          {person.website && (
            <a
              className="text-link"
              rel="noreferrer nofollow"
              href={person.website}
            >
              {person.website}
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
