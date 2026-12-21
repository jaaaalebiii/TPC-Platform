import { notFound } from "next/navigation";
import { feed, thread } from "@/server/photo-data";
import { session } from "@/server/access";
import { isUuid } from "@/photography";
import { PhotoCredit } from "@/components/PhotoFeed";
import { PhotoDisplay } from "@/components/PhotoDisplay";
import { PhotoControls } from "@/components/PhotoEditor";
import { EditorialForm, ReportContent } from "@/components/EditorialForm";
import { Avatar } from "@/components/Avatar";
import { formatIST } from "@/time";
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
        <Avatar username={post.username} name={post.author} /> <PhotoCredit post={post} /> · {formatIST(post.published)} · {post.likes} likes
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
      {post.owner && (
        <div>
          <EditorialForm
            action="feature_consent"
            label="Allow editorial features"
          >
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="enabled" value="true" />
          </EditorialForm>
          <EditorialForm
            action="feature_consent"
            label="Withdraw feature consent"
          >
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="enabled" value="false" />
          </EditorialForm>
        </div>
      )}
      {viewer && <ReportContent post={id} />}
      <h2>Recent comments</h2>
      {comments.length ? (
        comments.map((comment) => (
          <article key={comment.id} className="photo-comment">
            <Avatar username={comment.username} name={comment.author} /> <strong>{comment.author ?? "TPC member"}</strong> <small>{formatIST(comment.created)}</small>
            <p>{comment.body}</p>
            {viewer && <ReportContent post={id} comment={comment.id} />}
          </article>
        ))
      ) : (
        <p>No comments yet.</p>
      )}
    </div>
  );
}
