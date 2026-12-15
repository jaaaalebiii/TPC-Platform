import { Preview } from "@/components/Preview";
import { PhotoFeed } from "@/components/PhotoFeed";
import type { Query } from "@/server/photo-data";
const title = "Discover";
export const metadata = { title: title + " · Student community" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Query>;
}) {
  return (
    <Preview area="student" title={title} live>
      <PhotoFeed base="/student" query={await searchParams} />
    </Preview>
  );
}
