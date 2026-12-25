import Link from "next/link";
import type { Route } from "next";
import { feed, type Query, type Post } from "@/server/photo-data";
import { session } from "@/server/access";
import { categories } from "@/photography";
import { PhotoDisplay } from "./PhotoDisplay";
import { PhotoControls } from "./PhotoEditor";
import { Avatar } from "./Avatar";
import styles from "./PhotoFeed.module.css";

export async function PhotoFeed({
  base,
  query,
  publicOnly = false,
  username,
  editorial = false,
}: {
  base: Route;
  query: Query;
  publicOnly?: boolean;
  username?: string;
  editorial?: boolean;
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
    <div className={editorial ? styles.editorialFeed : undefined}>
      <div
        role="group"
        aria-label="Filter photos"
        className={`filters photo-filters ${editorial ? styles.editorialFilters : ""}`}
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
        <div
          className={`prints ${editorial ? styles.editorialPrints : ""}`}
          data-count={editorial ? result.posts.length : undefined}
        >
          {result.posts.map((post, index) => (
            <PostCard
              key={post.id}
              post={post}
              signedIn={!!viewer}
              editorial={editorial}
              eager={editorial && index === 0}
            />
          ))}
        </div>
      ) : (
        editorial ? (
          <div className={styles.editorialEmpty} role="status">
            <span>PUBLIC CONTACT SHEET / EMPTY</span>
            <p>
              {result.category
                ? username
                  ? `No ${result.category} photographs in this portfolio yet.`
                  : `No public ${result.category} photographs yet.`
                : result.saved
                  ? "No visible bookmarked photographs."
                  : username
                    ? "No photographs in this portfolio yet."
                    : "No public photographs to show yet."}
            </p>
            <Link href={base}>{username ? "Return to portfolio" : "See all public photographs"}</Link>
          </div>
        ) : (
          <p className="note">
            {result.saved
              ? "No visible bookmarked photographs."
              : "No photographs to show."}
          </p>
        )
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
    </div>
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
  editorial = false,
  eager = false,
}: {
  post: Post;
  signedIn: boolean;
  editorial?: boolean;
  eager?: boolean;
}) {
  const image = post.images[0];
  if (!image) return null;
  return (
    <figure className={editorial ? styles.editorialCard : undefined}>
      <PhotoDisplay
        photo={image}
        alt={post.caption}
        eager={eager}
        failureStyle={editorial ? "editorial" : "standard"}
      />
      <figcaption>
        <Link
          href={`/photos/${post.id}`}
          className={editorial ? styles.editorialTitle : "photo-caption"}
        >
          {post.caption}
        </Link>
        <small className={editorial ? styles.editorialCredit : undefined}>
          {editorial ? (
            <>
              <span className={styles.editorialByline}>
                <Avatar username={post.username} name={post.author} />
                <span className={styles.editorialAttribution}>
                  <PhotoCredit post={post} />
                </span>
              </span>
              <span className={styles.editorialCategory}>{post.category}</span>
            </>
          ) : (
            <>
              <Avatar username={post.username} name={post.author} />{" "}
              <PhotoCredit post={post} />
              {[
                post.category,
                `${post.images.length} ${post.images.length === 1 ? "photo" : "photos"}`,
                `${post.likes} likes`,
              ].join(" \u00b7 ")}
            </>
          )}
        </small>
      </figcaption>
      {signedIn && <PhotoControls post={post} />}
    </figure>
  );
}
