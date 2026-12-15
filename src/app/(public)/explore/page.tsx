import { Preview } from "@/components/Preview";
import { PhotoFeed } from "@/components/PhotoFeed";
import type { Query } from "@/server/photo-data";
const title = "Explore";
export const metadata = { title: title + " · Public site" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Query>;
}) {
  return (
    <Preview area="public" title={title} live>
      <PhotoFeed base="/explore" query={await searchParams} publicOnly />
    </Preview>
  );
}
