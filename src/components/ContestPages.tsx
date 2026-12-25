import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAccount } from "@/server/access";
import { listContests, readContest } from "@/server/contest-data";
import { contestDate, type Contest, type ContestArea, type ContestSummary } from "@/contests";
import { isUuid } from "@/photography";
import { Preview } from "./Preview";
import { ContestAdmin, ContestSettings } from "./ContestAdmin";
import { ContestStudent } from "./ContestStudent";
import { ContestImage } from "./ContestImage";
import styles from "./ActivityPages.module.css";

const roots = {
  public: "/contests",
  student: "/student/contests",
  admin: "/admin/contests",
} as const;
const descriptions = {
  public: "Browse scheduled competitions and published results.",
  student:
    "Enter competitions, review your submissions and open assigned judging.",
  admin: "Manage competitions, assigned judges and result publication.",
};
function contestDisplayState(item: ContestSummary, now = Date.now()) {
  if (item.stage !== "scheduled") return item.stage;
  const opens = Date.parse(item.opens);
  const closes = Date.parse(item.closes);
  if (!Number.isFinite(opens) || !Number.isFinite(closes)) return item.stage;
  if (Number.isFinite(opens) && now < opens) return "scheduled";
  if (now >= closes) return "closed";
  return "open";
}
function ContestRow({ item, area }: { item: ContestSummary; area: ContestArea }) {
  const state = contestDisplayState(item);
  return (
    <li className={styles.contestRow}>
      <div className={styles.contestRowMain}>
        <span className={styles.contestTheme}>{item.theme}</span>
        <h3><Link href={`${roots[area]}/${item.id}`}>{item.name}</Link></h3>
        <span className={styles.contestDeadline}>Entries close {contestDate(item.closes)}</span>
      </div>
      <div className={styles.contestRowAside}>
        <span className={styles.status} data-stage={state}>{state}</span>
        {item.assigned && <span className={styles.contestRole}>Assigned judge</span>}
        {!!item.attempts && <span className={styles.contestRole}>{item.attempts} of your entries</span>}
        <Link className={styles.rowLink} href={`${roots[area]}/${item.id}`}>View competition <span aria-hidden="true">↗</span></Link>
      </div>
    </li>
  );
}
export async function ContestList({
  area,
  search,
}: {
  area: ContestArea;
  search: Promise<{ page?: string }>;
}) {
  if (area !== "public") await requireAccount(area);
  const query = await search;
  const page = Math.min(
    10000,
    Math.max(0, Number.parseInt(query.page ?? "0", 10) || 0),
  );
  const contests = await listContests(area, page);
  const title = area === "admin" ? "Contests & judging" : "Contests";
  const publicFeature = area === "public"
    ? contests.find((item) => contestDisplayState(item) === "open") ?? contests.find((item) => contestDisplayState(item) === "scheduled")
    : undefined;
  const supporting = publicFeature ? contests.filter((item) => item.id !== publicFeature.id) : contests;
  return (
    <Preview area={area} title={title} section="Contests" editorial compact>
      <p className={styles.introduction}>{descriptions[area]}</p>
      {area === "admin" && <ContestSettings />}
      {publicFeature && (
        <article className={styles.featuredContest} data-contest-layout="exhibition">
          <div className={styles.featuredContestCopy}>
            <div className={styles.featuredContestTopline}>
              <span>Featured competition</span>
              <span className={styles.status} data-stage={contestDisplayState(publicFeature)}>{contestDisplayState(publicFeature)}</span>
            </div>
            <p className={styles.featuredContestTheme}>{publicFeature.theme}</p>
            <h2><Link href={`${roots.public}/${publicFeature.id}`}>{publicFeature.name}</Link></h2>
            <p className={styles.featuredContestDeadline}>Entries close {contestDate(publicFeature.closes)}</p>
            <Link className={styles.featuredContestLink} href={`${roots.public}/${publicFeature.id}`}>View competition <span aria-hidden="true">↗</span></Link>
          </div>
          <div className={styles.exhibitionPlate} aria-hidden="true">
            <span>THEME</span>
            <p>{publicFeature.theme}</p>
          </div>
        </article>
      )}
      <section className={styles.contestCatalogue} data-contest-layout="catalogue">
        <div className={styles.catalogueHeading}>
          <h2>{publicFeature ? "Also on view" : area === "student" ? "Contest history and entries" : "Competition catalogue"}</h2>
          {publicFeature && <span>{supporting.length} other competitions</span>}
        </div>
        {supporting.length ? (
          <ol className={styles.contestRows}>
            {supporting.slice(0, 20).map((item) => <ContestRow key={item.id} item={item} area={area} />)}
          </ol>
        ) : !publicFeature ? (
          <p className={styles.emptyState}>No competitions on this page.</p>
        ) : <p className={styles.emptyState}>No other competitions on this page.</p>}
      </section>
      <nav aria-label="Contest pages" className={styles.pagination}>
        {page > 0 && (
          <Link href={`${roots[area]}?page=${page - 1}`}>
            Newer competitions
          </Link>
        )}
        {contests.length > 20 && (
          <Link href={`${roots[area]}?page=${page + 1}`}>
            Older competitions
          </Link>
        )}
      </nav>
    </Preview>
  );
}
function ContestResults({ contest }: { contest: Contest }) {
  if (!contest.results) return null;
  return (
    <section className={`contest-section ${styles.detailSection}`} aria-label="Published results">
      <div className={styles.sectionHeading}><span>RESULTS</span><h2>Results</h2></div>
    <ol className={`contest-grid ${styles.cardGrid}`}>
        {contest.results.map((item) => (
          <li key={item.rank} className={`contest-card ${styles.card}`}>
            <h3>
              {item.rank === 1 ? "Winner" : `Place ${item.rank}`}
              {item.mine ? " · Your submission" : ""}
            </h3>
            {item.image && (
              <ContestImage
                purpose="gallery"
                id={item.image}
                alt={`Contest photograph for place ${item.rank}`}
              />
            )}
            {item.caption && <p>{item.caption}</p>}
            {item.photographer && <p>{item.photographer}</p>}
            <p>{item.total.toFixed(2)} / 100</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
export async function ContestDetail({
  area,
  params,
}: {
  area: ContestArea;
  params: Promise<{ id: string }>;
}) {
  const account = area === "public" ? null : await requireAccount(area);
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const contest = await readContest(area, id);
  if (!contest) notFound();
  return (
    <Preview area={area} title={contest.name} section="Contests" editorial>
      <Link className={styles.backLink} href={roots[area]}>All competitions</Link>
      <section
        className={`contest-section contest-intro ${styles.detailIntro}`}
        aria-label="Contest details"
      >
        <p className={styles.eventLead}>{contest.theme}</p>
        <p>
          Entries open {contestDate(contest.opens)} and close{" "}
          {contestDate(contest.closes)}.
        </p>
        <p>
          <span className={styles.status} data-stage={contest.stage}>{contest.stage}</span>{" "}
          {contest.eligibility === "invite"
            ? "This competition uses an explicit invitation list."
            : "Open to verified campus accounts."}{" "}
          Up to {contest.limit} entries per member.
        </p>
        <p>{contest.blind ? "Blind judging. Assigned judges see anonymous entries." : "Non-blind judging. You can explicitly share a contest name and entry caption with assigned judges when submitting."}</p>
        <h2>Rules</h2>
        <p className="contest-rules">{contest.rules}</p>
        <h2>Scoring criteria</h2>
        <ul>
          {contest.rubric.map((criterion) => (
            <li key={criterion.label}>
              {criterion.label} · {criterion.max} points · weight{" "}
              {criterion.weight}
            </li>
          ))}
        </ul>
        {area === "public" && (
          <Link href={`/student/contests/${id}`}>Student contest page</Link>
        )}
      </section>
      {area === "admin" && <ContestAdmin contest={contest} />}
      {area === "student" && account && (
        <ContestStudent contest={contest} account={account.id} />
      )}
      <ContestResults contest={contest} />
    </Preview>
  );
}
