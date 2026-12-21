import { Preview } from "@/components/Preview";
import { PhotoFeed } from "@/components/PhotoFeed";
import type { Query } from "@/server/photo-data";
import { editorial } from "@/server/editorial";
import { requireAccount } from "@/server/access";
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
    <Preview area="student" title={title} live>
      {announcements.length > 0 && (
        <section aria-label="Announcements">
          <h2>Announcements</h2>
          {announcements.slice(0, 20).map((item) => (
            <article key={item.id}>
              <h3>{item.title}</h3>
              <p>{item.body}</p>
            </article>
          ))}
        </section>
      )}
      <PhotoFeed base="/student" query={await searchParams} />
    </Preview>
  );
}
