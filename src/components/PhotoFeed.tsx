import Link from "next/link";
import type { Route } from "next";
import { feed, type Query, type Post } from "@/server/photo-data";
import { session } from "@/server/access";
import { categories } from "@/photography";
import { PhotoDisplay } from "./PhotoDisplay";
import { PhotoControls } from "./PhotoEditor";
import { Avatar } from "./Avatar";

export async function PhotoFeed({
  base,
  query,
  publicOnly = false,
  username,
}: {
  base: Route;
  query: Query;
  publicOnly?: boolean;
  username?: string;
}) {
  const [viewer, result] = await Promise.all([
    session(),
    feed(query, { publicOnly, ...(username ? { username } : {}) }),
  ]);
  function link(filter?: string, saved = false, before?: string) {
    const params = new URLSearchParams();
    if (filter) params.set("category", filter);
    if (saved) params.set("view", "saved");
    if (before) params.set("before", before);
    return (params.size ? base + "?" + params : base) as Route;
  }
  return (
    <>
      <div
        role="group"
        aria-label="Filter photos"
        className="filters photo-filters"
      >
        {[undefined, ...categories].map((category) => (
          <Link
            key={category ?? "all"}
            href={link(category, result.saved)}
            aria-current={category === result.category ? "true" : undefined}
          >
            {category ?? "All"}
          </Link>
        ))}
        {!publicOnly && !username && viewer && (
          <Link
            href={link(result.category, !result.saved)}
            aria-current={result.saved ? "true" : undefined}
          >
            Bookmarks
          </Link>
        )}
      </div>
      {result.posts.length ? (
        <div className="prints">
          {result.posts.map((post) => (
            <PostCard key={post.id} post={post} signedIn={!!viewer} />
          ))}
        </div>
      ) : (
        <p className="note">
          {result.saved
            ? "No visible bookmarked photographs."
            : "No photographs to show."}
        </p>
      )}
      {result.next && (
        <Link
          className="text-link"
          href={link(result.category, result.saved, result.next)}
        >
          Older photographs
        </Link>
      )}
      {query.before && (
        <Link className="text-link" href={link(result.category, result.saved)}>
          Back to newest
        </Link>
      )}
    </>
  );
}
export function PhotoCredit({ post }: { post: Post }) {
  return post.username ? (
    <Link className="text-link" href={`/people/${post.username}`}>
      {post.author}
    </Link>
  ) : (
    <span>TPC photographer</span>
  );
}
export function PostCard({
  post,
  signedIn,
}: {
  post: Post;
  signedIn: boolean;
}) {
  const image = post.images[0];
  if (!image) return null;
  return (
    <figure>
      <PhotoDisplay photo={image} alt={post.caption} />
      <figcaption>
        <Link href={`/photos/${post.id}`} className="photo-caption">
          {post.caption}
        </Link>
        <small>
          <Avatar username={post.username} name={post.author} /> <PhotoCredit post={post} /> · {post.category} · {post.images.length}{" "}
          {post.images.length === 1 ? "photo" : "photos"} · {post.likes} likes
        </small>
      </figcaption>
      {signedIn && <PhotoControls post={post} />}
    </figure>
  );
}
