import Link from "next/link";
import { Aperture, ArrowDown, ArrowUpRight } from "lucide-react";
import { AboutHeroPhoto } from "./AboutHeroPhoto";
import { PhotoDisplay } from "@/components/PhotoDisplay";
import { approvedMember, curatedMembers } from "@/content/members";
import type { Post } from "@/server/photo-data";
import { editorial } from "@/server/editorial";
import { feed } from "@/server/photo-data";
import { MembersHoneycomb } from "../members/MembersHoneycomb";
import styles from "./about.module.css";

export const metadata = { title: "About · Public site" };

// This exact caption is used by the avatar attribution regression fixture,
// not as an editorial photograph. Do not promote that test content as the hero.
const isEditorialPhotograph = (post: Post) =>
  post.caption.trim().toLocaleLowerCase() !== "synthetic avatar attribution";

const principles = [
  {
    number: "01",
    title: "Observe",
    text: "Give the ordinary a second look. A place, a gesture or a passing light can hold a whole story.",
  },
  {
    number: "02",
    title: "Capture",
    text: "Make photographs in your own way, with room to experiment and learn by doing.",
  },
  {
    number: "03",
    title: "Create",
    text: "Share work, exchange perspectives and take part in the club’s creative activities.",
  },
  {
    number: "04",
    title: "Connect",
    text: "Meet through photographs, campus walks, events and the stories we notice together.",
  },
];

function Photograph({ post, index }: { post: Post; index: number }) {
  const image = post.images[0];
  if (!image) return null;

  return (
    <figure className={styles.photograph}>
      <Link
        href={`/photos/${post.id}`}
        className={styles.imageLink}
        aria-label={`View photograph: ${post.caption}`}
      >
        <PhotoDisplay photo={image} alt={post.caption} />
      </Link>
      <figcaption className={styles.caption}>
        <Link href={`/photos/${post.id}`} className={styles.captionTitle}>
          {post.caption}
        </Link>
        <span className={styles.photoDetails}>
          <span>
            {post.username ? (
              <Link href={`/people/${post.username}`} className={styles.credit}>
                {post.author}
              </Link>
            ) : (
              "TPC photographer"
            )}
          </span>
          <span aria-hidden="true">/</span>
          <span>{post.category}</span>
          <span aria-hidden="true">/</span>
          <span>Frame {String(index + 1).padStart(2, "0")}</span>
        </span>
      </figcaption>
    </figure>
  );
}

export default async function AboutPage() {
  const [content, gallery] = await Promise.all([
    editorial("public"),
    feed({}, { publicOnly: true }),
  ]);
  const committeePreview = curatedMembers.map(approvedMember);
  const editorialPhotographs = gallery.posts.filter(
    (post) => post.images.length > 0 && isEditorialPhotograph(post),
  );
  const lead = editorialPhotographs[0];
  const leadPhoto = lead?.images[0];
  const contact = content.club?.contact?.trim();
  const publicContact =
    contact && contact !== "Club contact details are awaiting confirmation."
      ? contact
      : undefined;
  const photographs = editorialPhotographs
    .filter((post) => post.id !== lead?.id)
    .slice(0, 3);

  return (
    <article className={styles.page}>
      <section className={styles.hero} aria-labelledby="about-title">
        <div className={styles.masthead}>
          <span>TPC / SIT Pune</span>
          <span>Photography, in good company</span>
        </div>

        <div className={styles.heroGrid}>
          <div className={styles.heroCopy}>
            <p className={styles.eyebrow}>A campus photography community</p>
            <h1 id="about-title" className={styles.heroHeadline}>
              <span>More than</span>
              <span>photographs.</span>
              <em>A way of seeing.</em>
            </h1>
            <p className={styles.intro}>
              {content.club?.about ||
                "The Photography Club at Symbiosis Institute of Technology, Pune brings people together to share photographs, explore creativity and document campus life."}
            </p>
            <div className={styles.heroActions}>
              <Link className={styles.primaryLink} href="/explore">
                Explore photographs <ArrowUpRight size={18} aria-hidden="true" />
              </Link>
              <a className={styles.scrollLink} href="#philosophy">
                Read our story <ArrowDown size={16} aria-hidden="true" />
              </a>
            </div>
          </div>

          <div className={styles.heroVisual}>
            {lead && leadPhoto ? (
              <AboutHeroPhoto
                photo={leadPhoto}
                postId={lead.id}
                caption={lead.caption}
              />
            ) : (
              <div className={styles.emptyFrame}>
                <span className={styles.frameIndex}>
                  PUBLIC FRAME / WAITING FOR LIGHT
                </span>
                <Aperture className={styles.emptyAperture} aria-hidden="true" />
                <p>No public photographs yet.</p>
                <span>Photographs appear here when members choose to share them publicly.</span>
              </div>
            )}
            <span className={styles.visualNote} aria-hidden="true">
              Light / place / people
            </span>
          </div>
        </div>
        <a className={styles.scrollCue} href="#philosophy">
          <span>Scroll to explore</span>
          <ArrowDown size={16} aria-hidden="true" />
        </a>
      </section>

      <section
        id="philosophy"
        className={styles.philosophy}
        aria-labelledby="philosophy-title"
      >
        <div className={styles.sectionLead}>
          <p className={styles.eyebrow}>A practice, not a checklist</p>
          <h2 id="philosophy-title">
            Look closer.<br />
            <em>Stay curious.</em>
          </h2>
        </div>
        <ol className={styles.principles}>
          {principles.map((principle) => (
            <li key={principle.number}>
              <span className={styles.principleNumber}>{principle.number}</span>
              <h3>{principle.title}</h3>
              <p>{principle.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className={styles.lenses} aria-labelledby="lenses-title">
        <div className={styles.galleryHeading}>
          <div>
            <p className={styles.eyebrow}>Selected from public photographs</p>
            <h2 id="lenses-title">
              Life through <em>our lenses.</em>
            </h2>
          </div>
          <Link className={styles.textLink} href="/explore">
            Visit Explore <ArrowUpRight size={17} aria-hidden="true" />
          </Link>
        </div>
        {photographs.length ? (
          <div className={styles.gallery}>
            {photographs.map((post, index) => (
              <Photograph key={post.id} post={post} index={index + 1} />
            ))}
          </div>
        ) : (
          <div className={styles.galleryEmpty}>
            <span>PUBLIC CONTACT SHEET / 01</span>
            <p>
              {lead
                ? "One public photograph is on view above. More will appear here as members publish their work."
                : "This space is ready for photographs members choose to share publicly."}
            </p>
          </div>
        )}
      </section>

      <section className={styles.committee} aria-labelledby="committee-title">
        <div className={styles.committeeLabel}>
          <p className={styles.eyebrow}>The people who bring it together</p>
          <div className={styles.committeePreview}>
            <span className={styles.committeePreviewLabel}>Committee / current preview</span>
            <MembersHoneycomb members={committeePreview} compact />
          </div>
          <span aria-hidden="true">TPC / COMMUNITY</span>
        </div>
        <div className={styles.committeeContent}>
          <h2 id="committee-title">
            Made by <em>many eyes.</em>
          </h2>
          <p className={styles.committeeCopy}>
            {content.club?.committee ||
              "The club’s committee helps bring members together around photography, creative activities and campus life."}
          </p>
          <p className={styles.committeeNote}>
            Committee details are maintained by the club. Names and portraits
            appear here only when included in its public information.
          </p>
          <Link className={styles.membersLink} href="/members">
            Meet the collective <ArrowUpRight size={17} aria-hidden="true" />
          </Link>
        </div>
      </section>

      <section className={styles.invitation} aria-labelledby="invitation-title">
        <p className={styles.eyebrow}>A frame has room for another view</p>
        <h2 id="invitation-title">
          Every perspective belongs <em>in the frame.</em>
        </h2>
        <p>
          Find a photograph that stays with you, follow a contest, or sign in
          to the member space if you already have access.
        </p>
        <div className={styles.invitationLinks}>
          <Link className={styles.primaryLink} href="/explore">
            Explore the gallery <ArrowUpRight size={18} aria-hidden="true" />
          </Link>
          <Link className={styles.secondaryLink} href="/contests">
            View contests <ArrowUpRight size={17} aria-hidden="true" />
          </Link>
          <Link className={styles.secondaryLink} href="/sign-in">
            Member sign in <ArrowUpRight size={17} aria-hidden="true" />
          </Link>
        </div>
      </section>

      <div className={styles.colophon}>
        <span>TPC / The Photography Club</span>
        <span>Symbiosis Institute of Technology · Pune</span>
        {publicContact && (
          <span className={styles.contactLine}>
            <strong>Contact /</strong> {publicContact}
          </span>
        )}
        <a href="#about-title">Back to the opening ↑</a>
      </div>
    </article>
  );
}
