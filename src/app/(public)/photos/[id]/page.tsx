import { notFound } from "next/navigation";
import { feed, thread } from "@/server/photo-data";
import { session } from "@/server/access";
import { isUuid } from "@/photography";
import { PhotoCredit } from "@/components/PhotoFeed";
import { PhotoDisplay } from "@/components/PhotoDisplay";
import { PhotoControls } from "@/components/PhotoEditor";
export const metadata = { title: "Photograph" };
export default async function PhotoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const [
    {
      posts: [post],
    },
    viewer,
  ] = await Promise.all([feed({}, { post: id }), session()]);
  if (!post) notFound();
  const comments = await thread(id);
  return (
    <div className="wrap space photo-detail">
      <p className="tag">{post.category}</p>
      <h1>{post.caption}</h1>
      <p>
        <PhotoCredit post={post} /> · {post.likes} likes
      </p>
      {post.images.map((image, i) => (
        <figure key={image.id}>
          <PhotoDisplay
            photo={image}
            alt={
              post.caption + (post.images.length > 1 ? ` (photo ${i + 1})` : "")
            }
            detail
          />
          {Object.keys(image.metadata).length > 0 && (
            <figcaption>
              <small>
                {Object.entries(image.metadata)
                  .map(([tag, value]) =>
                    tag === "FNumber"
                      ? `ƒ/${value}`
                      : tag === "ExposureTime"
                        ? `${Number(value.toPrecision(3))} s`
                        : tag === "FocalLength"
                          ? `${value} mm`
                          : `ISO ${value}`,
                  )
                  .join(" · ")}
              </small>
            </figcaption>
          )}
        </figure>
      ))}
      {viewer && <PhotoControls post={post} detail />}
      <h2>Recent comments</h2>
      {comments.length ? (
        comments.map((comment, i) => (
          <article key={i} className="photo-comment">
            <strong>{comment.author ?? "TPC member"}</strong>
            <p>{comment.body}</p>
          </article>
        ))
      ) : (
        <p>No comments yet.</p>
      )}
    </div>
  );
}
