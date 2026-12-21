import { visibleProfile } from "@/server/access";
import { notFound } from "next/navigation";
import { PhotoFeed } from "@/components/PhotoFeed";
import type { Query } from "@/server/photo-data";
import type { Route } from "next";
import { Avatar } from "@/components/Avatar";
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
    <div className="wrap space">
      <p className="tag">@{person.username}</p>
      <div className="portfolio-heading"><Avatar username={person.username} name={person.display_name} size="medium" /><h1>{person.display_name}</h1></div>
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
      <h2>Portfolio</h2>
      <PhotoFeed
        base={`/people/${person.username}` as Route}
        query={await searchParams}
        username={person.username}
      />
    </div>
  );
}
