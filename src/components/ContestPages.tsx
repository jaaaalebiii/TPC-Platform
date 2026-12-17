import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAccount } from "@/server/access";
import { listContests, readContest } from "@/server/contest-data";
import { contestDate, type Contest, type ContestArea } from "@/contests";
import { isUuid } from "@/photography";
import { Preview } from "./Preview";
import { ContestAdmin, ContestSettings } from "./ContestAdmin";
import { ContestStudent } from "./ContestStudent";
import { ContestImage } from "./ContestImage";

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
  return (
    <Preview area={area} title={title} section="Contests">
      <p className="prose">{descriptions[area]}</p>
      {area === "admin" && <ContestSettings />}
      <h2>
        {area === "student" ? "Contest history and entries" : "Competitions"}
      </h2>
      <div className="contest-grid">
        {contests.slice(0, 20).map((item) => (
          <article className="contest-card" key={item.id}>
            <h2>
              <Link href={`${roots[area]}/${item.id}`}>{item.name}</Link>
            </h2>
            <p>{item.theme}</p>
            <p>
              {item.stage} · Entries close {contestDate(item.closes)}
            </p>
            {!!item.attempts && <p>{item.attempts} of your submissions</p>}
            {item.assigned && <p>Assigned judge</p>}
          </article>
        ))}
      </div>
      {!contests.length && <p>No competitions on this page.</p>}
      <nav aria-label="Contest pages" className="flex gap-4">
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
    <section className="contest-section" aria-label="Published results">
      <h2>Results</h2>
      <ol className="contest-grid">
        {contest.results.map((item) => (
          <li key={item.rank} className="contest-card">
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
    <Preview area={area} title={contest.name} section="Contests">
      <Link href={roots[area]}>All competitions</Link>
      <section
        className="contest-section contest-intro"
        aria-label="Contest details"
      >
        <p>{contest.theme}</p>
        <p>
          Entries open {contestDate(contest.opens)} and close{" "}
          {contestDate(contest.closes)}.
        </p>
        <p>
          Status {contest.stage}.{" "}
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
