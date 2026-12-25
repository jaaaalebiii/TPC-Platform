import { notFound } from "next/navigation";
import { feed, thread } from "@/server/photo-data";
import { session } from "@/server/access";
import { isUuid } from "@/photography";
import { PhotoCredit } from "@/components/PhotoFeed";
import { PhotoControls } from "@/components/PhotoEditor";
import { EditorialForm, ReportContent } from "@/components/EditorialForm";
import { Avatar } from "@/components/Avatar";
import { formatIST } from "@/time";
import Link from "next/link";
import { PhotoViewer } from "./PhotoViewer";
import styles from "./photo-viewer.module.css";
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
    <article className={styles.page}>
      <PhotoViewer photos={post.images} caption={post.caption} />
      <section className={styles.story} aria-labelledby="photo-title">
        <div className={styles.captionBlock}>
          <p className={styles.category}>{post.category}</p>
          <h1 id="photo-title">{post.caption}</h1>
          <p className={styles.creditLine}>
            <Avatar username={post.username} name={post.author} />
            <PhotoCredit post={post} />
            <span aria-hidden="true">·</span>
            <time dateTime={post.published}>{formatIST(post.published)}</time>
            <span aria-hidden="true">·</span>
            <span>{post.likes} likes</span>
          </p>
        </div>
        <div className={styles.actions}>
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
        </div>
      </section>

      <section className={styles.comments} aria-labelledby="comments-title">
        <h2 id="comments-title">Conversation</h2>
        {comments.length ? (
          comments.map((comment) => (
            <article key={comment.id} className={styles.comment}>
              <div className={styles.commentHead}>
                <Avatar username={comment.username} name={comment.author} />
                <strong>{comment.author ?? "TPC member"}</strong>
                <time dateTime={comment.created}>{formatIST(comment.created)}</time>
              </div>
              <p>{comment.body}</p>
              {viewer && <ReportContent post={id} comment={comment.id} />}
            </article>
          ))
        ) : (
          <p>No comments yet.</p>
        )}
      </section>
      <div className={styles.returnLink}>
        <Link href="/explore">Back to Explore</Link>
      </div>
    </article>
  );
}
