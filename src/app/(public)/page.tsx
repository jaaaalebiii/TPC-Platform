import Link from "next/link";
import { Aperture, ArrowDownRight, ArrowUpRight } from "lucide-react";
import { PhotoDisplay } from "@/components/PhotoDisplay";
import { feed, type Post } from "@/server/photo-data";
import { editorial } from "@/server/editorial";
import { upcomingEvents } from "@/server/event-data";
import { approvedMember, curatedMembers } from "@/content/members";
import {
  localDesignReferences,
  localReferencePreviewEnabled,
} from "@/server/local-design-references";
import { formatIST } from "@/time";
import styles from "./home.module.css";

export const metadata = {
  title: "The Photography Club · SIT Pune",
  description:
    "Photographs, perspectives and campus life from TPC at SIT Pune.",
};

const editorialImage = (post: Post) =>
  post.images[0] &&
  post.caption.trim().toLocaleLowerCase() !== "synthetic avatar attribution";
const collectiveTeaser = curatedMembers.map(approvedMember);

function Credit({ post }: { post: Post }) {
  return post.username ? (
    <Link href={`/people/${post.username}`} className={styles.credit}>
      {post.author}
    </Link>
  ) : (
    <span>TPC photographer</span>
  );
}

function Photograph({
  post,
  frameNumber,
  lead = false,
}: {
  post: Post;
  frameNumber: number;
  lead?: boolean;
}) {
  const photo = post.images[0];
  if (!photo) return null;
  return (
    <figure className={`${styles.print} ${lead ? styles.printLead : ""}`}>
      <Link href={`/photos/${post.id}`} className={styles.printImage}>
        <div className={styles.mediaFrame}>
          <PhotoDisplay photo={photo} alt={post.caption} />
        </div>
        <span className={styles.frameLabel} aria-hidden="true">
          TPC / FRAME {String(frameNumber).padStart(2, "0")}
        </span>
      </Link>
      <figcaption>
        <Link href={`/photos/${post.id}`} className={styles.caption}>
          {post.caption}
        </Link>
        <p>
          <Credit post={post} />
          <span aria-hidden="true"> / </span>
          {post.category}
        </p>
      </figcaption>
    </figure>
  );
}

function LocalReferencePhoto({
  reference,
  hero = false,
}: {
  reference: (typeof localDesignReferences)[number];
  hero?: boolean;
}) {
  const image = (
    <div className={styles.referenceImage}>
      {/* Local-only design photographs are served by a loopback/dev-gated route. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`/api/local-design-reference/${reference.id}`}
        alt={reference.alt}
        width={reference.width}
        height={reference.height}
        loading={hero ? "eager" : "lazy"}
        decoding="async"
        fetchPriority={hero ? "high" : "auto"}
      />
      {hero && (
        <span className={styles.referenceFrameTag}>
          LOCAL REFERENCE / NOT FOR PUBLIC USE
        </span>
      )}
    </div>
  );
  const caption = (
    <>
      <span>REFERENCE {reference.id}</span>
      <strong>{reference.label}</strong>
    </>
  );

  return hero ? (
    <div className={styles.referenceHero}>
      {image}
      <div className={styles.referenceCaption}>{caption}</div>
    </div>
  ) : (
    <figure className={styles.referenceTile}>
      {image}
      <figcaption className={styles.referenceCaption}>{caption}</figcaption>
    </figure>
  );
}

function PublicGallery({
  posts,
  hasLead,
  referencePreview = false,
}: {
  posts: Post[];
  hasLead: boolean;
  referencePreview?: boolean;
}) {
  const titleId = referencePreview ? "public-gallery-title" : "gallery-title";
  return (
    <section
      className={styles.gallery}
      id={referencePreview ? "public-photographs" : "photographs"}
      aria-labelledby={titleId}
    >
      <div className={styles.sectionHead}>
        <div>
          <p className={styles.eyebrow}>
            {referencePreview
              ? "Live public TPC feed / authorized media"
              : "Selected from the public gallery"}
          </p>
          <h2 id={titleId}>
            {referencePreview ? (
              "Public photographs"
            ) : (
              <>
                A few frames <em>from here.</em>
              </>
            )}
          </h2>
        </div>
        <Link href="/explore" className={styles.textLink}>
          Browse the gallery <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </div>
      {posts.length ? (
        <div className={styles.galleryGrid}>
          {posts.map((post, index) => (
            <Photograph
              key={post.id}
              post={post}
              frameNumber={index + (referencePreview ? 1 : 2)}
              lead={index === 0}
            />
          ))}
        </div>
      ) : (
        <p className={styles.galleryEmpty}>
          {hasLead
            ? "More public photographs will join the gallery as members share them."
            : "The public gallery is waiting for its first photograph. Browse the club while members choose what to share."}
        </p>
      )}
    </section>
  );
}

export default async function Home() {
  const [gallery, clubContent, events] = await Promise.all([
    feed({}, { publicOnly: true }),
    editorial("public"),
    upcomingEvents(),
  ]);
  const photographs = gallery.posts.filter(editorialImage);
  const lead = photographs[0];
  const recent = photographs.filter((post) => post.id !== lead?.id).slice(0, 3);
  const localPreview = localReferencePreviewEnabled();
  const referenceHero = localDesignReferences.find(
    (reference) => reference.id === "05",
  );
  const results = clubContent.results.slice(0, 3);
  const announcements = clubContent.announcements.slice(0, 2);

  return (
    <article className={styles.page}>
      <section className={styles.hero} aria-labelledby="home-title">
        <div className={styles.masthead}>
          <span>TPC / SIT PUNE</span>
          <span>A photography community</span>
        </div>
        {localPreview && (
          <p className={styles.localPreviewNotice} role="status">
            <strong>Local design preview</strong>
            <span>
              Temporary reference photographs are visible only in this loopback
              development session.
            </span>
          </p>
        )}
        <div className={styles.heroGrid}>
          <div className={styles.heroCopy}>
            <p className={styles.eyebrow}>Notice what stays with you</p>
            <h1 id="home-title">
              Every frame <em>tells a story.</em>
            </h1>
            <p className={styles.intro}>
              The Photography Club at Symbiosis Institute of Technology, Pune
              brings people together to share photographs, explore creativity
              and document campus life.
            </p>
            <div className={styles.heroLinks}>
              <Link href="/explore" className={styles.primaryLink}>
                Explore photographs{" "}
                <ArrowUpRight size={17} aria-hidden="true" />
              </Link>
              <Link href="/sign-in" className={styles.quietLink}>
                Sign in <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
            </div>
            <p className={styles.accessNote}>
              This committee preview is currently limited to approved beta
              testers.
            </p>
          </div>
          <figure
            className={`${styles.heroFigure} ${localPreview ? styles.localHeroFigure : ""}`}
          >
            {localPreview && referenceHero ? (
              <LocalReferencePhoto reference={referenceHero} hero />
            ) : lead && lead.images[0] ? (
              <>
                <Link href={`/photos/${lead.id}`} className={styles.heroImage}>
                  <div className={styles.mediaFrame}>
                    <PhotoDisplay
                      photo={lead.images[0]}
                      alt={lead.caption}
                      eager
                    />
                  </div>
                </Link>
                <figcaption className={styles.heroCaption}>
                  <span>PUBLIC FRAME / 01</span>
                  <strong>{lead.caption}</strong>
                  <small>
                    <Credit post={lead} /> · {lead.category}
                  </small>
                </figcaption>
              </>
            ) : (
              <div
                className={styles.emptyFrame}
                role="img"
                aria-label="Public photography gallery awaiting its first photograph"
              >
                <span>PUBLIC FRAME / WAITING FOR LIGHT</span>
                <Aperture aria-hidden="true" />
                <p>No public photographs yet.</p>
                <small>Shared photographs will find their place here.</small>
              </div>
            )}
            <span className={styles.frameNote}>SIT PUNE · THE COLLECTIVE</span>
          </figure>
        </div>
        <a className={styles.scrollCue} href="#photographs">
          <ArrowDownRight size={16} aria-hidden="true" /> Turn the page
        </a>
      </section>

      {localPreview ? (
        <>
          <section
            className={styles.gallery}
            id="photographs"
            aria-labelledby="reference-gallery-title"
          >
            <div className={styles.sectionHead}>
              <div>
                <p className={styles.eyebrow}>
                  Temporary local design references
                </p>
                <h2 id="reference-gallery-title">
                  Eight frames <em>to study.</em>
                </h2>
              </div>
              <span className={styles.localOnlyLabel}>
                Not licensed for public use
              </span>
            </div>
            <div className={styles.referenceGrid}>
              {localDesignReferences.map((reference) => (
                <LocalReferencePhoto key={reference.id} reference={reference} />
              ))}
            </div>
          </section>
          <PublicGallery
            posts={photographs.slice(0, 3)}
            hasLead={!!lead}
            referencePreview
          />
        </>
      ) : (
        <PublicGallery posts={recent} hasLead={!!lead} />
      )}

      <section className={styles.collective} aria-labelledby="collective-title">
        <div className={styles.collectiveTeaser} aria-label="Committee preview">
          {collectiveTeaser.map((member) => (
            <Link
              key={member.id}
              href="/members"
              className={styles.collectiveTile}
            >
              <span aria-hidden="true">
                {member.name
                  .split(/\s+/)
                  .map((part) => part[0])
                  .join("")}
              </span>
              <strong>{member.name}</strong>
              <small>{member.role}</small>
            </Link>
          ))}
        </div>
        <div className={styles.collectiveCopy}>
          <p className={styles.eyebrow}>Many ways of seeing</p>
          <h2 id="collective-title">
            The collective <em>behind the camera.</em>
          </h2>
          <p>
            Meet the people making space for photographs, conversation and a
            closer look at campus life.
          </p>
          <Link href="/members" className={styles.textLink}>
            Meet the collective <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </section>

      <section className={styles.activity} aria-labelledby="activity-title">
        <div className={styles.sectionHead}>
          <div>
            <p className={styles.eyebrow}>The club, in motion</p>
            <h2 id="activity-title">
              Gather, make <em>and share.</em>
            </h2>
          </div>
        </div>
        <div className={styles.activityGrid}>
          <div className={styles.activityColumn}>
            <div className={styles.activityLabel}>
              <span>01</span>
              <h3>Competitions</h3>
            </div>
            {results.length ? (
              <ul className={styles.activityList}>
                {results.map((result) => (
                  <li key={result.id}>
                    <Link href={`/contests/${result.id}`}>
                      {result.name}
                      <ArrowUpRight size={16} aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={styles.activityNote}>
                Prompts, perspectives and published results.
              </p>
            )}
            <Link href="/contests" className={styles.textLink}>
              Explore contests <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          </div>
          <div className={styles.activityColumn}>
            <div className={styles.activityLabel}>
              <span>02</span>
              <h3>Events</h3>
            </div>
            {events.length ? (
              <ul className={styles.activityList}>
                {events.map((event) => (
                  <li key={event.id}>
                    <Link href={`/events/${event.id}`}>
                      <span>
                        {event.title}
                        <small>
                          {formatIST(event.starts)} · {event.venue}
                        </small>
                      </span>
                      <ArrowUpRight size={16} aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={styles.activityNote}>
                Workshops, photowalks and time spent making together.
              </p>
            )}
            <Link href="/events" className={styles.textLink}>
              See club events <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      {announcements.length > 0 && (
        <section className={styles.notices} aria-labelledby="notices-title">
          <p className={styles.eyebrow}>Notes from the club</p>
          <h2 id="notices-title">
            On the <em>noticeboard.</em>
          </h2>
          <div className={styles.noticeList}>
            {announcements.map((notice) => (
              <article key={notice.id}>
                <span>{formatIST(notice.publish_at)}</span>
                <div>
                  <h3>{notice.title}</h3>
                  <p>{notice.body}</p>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      <section className={styles.closing} aria-labelledby="closing-title">
        <div className={styles.closingCopy}>
          <p className={styles.eyebrow}>A frame is only the beginning</p>
          <h2 id="closing-title">
            Look a little <em>closer.</em>
          </h2>
          <p>
            Find a photograph, learn about the club, or step into the stories
            members choose to share.
          </p>
          <div className={styles.heroLinks}>
            <Link href="/explore" className={styles.primaryLink}>
              Explore photographs <ArrowUpRight size={17} aria-hidden="true" />
            </Link>
            <Link href="/about" className={styles.quietLink}>
              About TPC <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </div>
        <div className={styles.closingContactSheet} aria-hidden="true">
          <span className={styles.contactSheetLabel}>TPC / CONTACT STRIP</span>
          <i />
          <i />
          <i />
          <span className={styles.contactSheetEnd}>24 — 26</span>
        </div>
      </section>
    </article>
  );
}
