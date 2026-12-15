import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Hero } from "@/components/Hero";
import { feed } from "@/server/photo-data";
import { PostCard } from "@/components/PhotoFeed";
import { Programme } from "@/components/Programme";
export default async function Home() {
  const { posts } = await feed({}, { publicOnly: true });
  return (
    <>
      <Hero />
      <div className="wrap space">
        <div className="sectionTitle">
          <h2>
            Featured <em>captures</em>
          </h2>
          <Link href="/explore">
            View all <ArrowUpRight size={18} />
          </Link>
        </div>
        {posts.length ? (
          <div className="prints">
            {posts.slice(0, 3).map((post) => (
              <PostCard key={post.id} post={post} signedIn={false} />
            ))}
          </div>
        ) : (
          <p className="note">No public photographs yet.</p>
        )}
        <h2>
          Club <em>calendar</em>
        </h2>
        <Programme />
        <Link className="more" href="/about">
          About the club & committee <ArrowUpRight />
        </Link>
      </div>
    </>
  );
}
