import { Preview } from "@/components/Preview";
import Link from "next/link";
import { editorial } from "@/server/editorial";
import { requireAccount } from "@/server/access";
import { EditorialForm } from "@/components/EditorialForm";
import { listContests } from "@/server/contest-data";
import { upcomingEvents } from "@/server/event-data";
import { contestDate } from "@/contests";
import { eventDate } from "@/events";
const title = "Overview";
export const metadata = { title: title + " · Committee admin" };
export default async function Page() {
  await requireAccount("admin");
  const [{ stats, club, reports }, contests, upcoming] = await Promise.all([
    editorial("admin"), listContests("admin", 0), upcomingEvents(),
  ]);
  const activeContests = contests.filter((item) => ["scheduled", "judging", "approved"].includes(item.stage)).slice(0, 3);
  return (
    <Preview area="admin" title={title}>
      <p className="prose">A live view of the club. Counts reflect current database records.</p>
      <dl className="metric-grid">
        {Object.entries(stats).map(([label, count]) => (
          <div className="metric-card" key={label}>
            <dt>{label}</dt>
            <dd>{count}</dd>
          </div>
        ))}
      </dl>
      <section className="admin-section" aria-label="Quick actions"><h2>Quick actions</h2><div className="button-row">
        <Link className="cta" href="/admin/announcements">Write announcement</Link>
        <Link href="/admin/moderation">Review reports</Link>
        <Link href="/admin/contests">Manage contests</Link>
        <Link href="/admin/events">Plan event</Link>
      </div></section>
      <div className="admin-overview-grid">
        <section className="admin-section"><h2>Pending reports</h2>
          {reports.filter((item) => !item.resolved).slice(0, 3).map((item) =>
            <p key={item.id}>{item.comment ? "Comment" : "Photograph"} · {item.reason}</p>)}
          {!reports.some((item) => !item.resolved) && <p className="note">No pending reports on this page.</p>}
          <Link href="/admin/moderation">Open moderation queue</Link>
        </section>
        <section className="admin-section"><h2>Active contests</h2>
          {activeContests.map((item) => <p key={item.id}><Link href={`/admin/contests/${item.id}`}>{item.name}</Link><small>{item.stage} · closes {contestDate(item.closes)}</small></p>)}
          {!activeContests.length && <p className="note">No active contests on this page.</p>}
        </section>
        <section className="admin-section"><h2>Upcoming events</h2>
          {upcoming.map((item) => <p key={item.id}><Link href={`/admin/events/${item.id}`}>{item.title}</Link><small>{eventDate(item.starts)}</small></p>)}
          {!upcoming.length && <p className="note">No upcoming events on this page.</p>}
        </section>
      </div>
      <details className="admin-section"><summary>Edit club information</summary>
        <EditorialForm action="club" label="Save club information">
        <label>
          About
          <textarea
            name="about"
            required
            maxLength={4000}
            defaultValue={club?.about}
          />
        </label>
        <label>
          Committee details
          <textarea
            name="committee"
            required
            maxLength={3000}
            defaultValue={club?.committee}
          />
        </label>
        <label>
          Contact
          <textarea
            name="contact"
            required
            maxLength={1000}
            defaultValue={club?.contact}
          />
        </label>
      </EditorialForm>
      </details>
    </Preview>
  );
}
