import Link from "next/link";
import { editorial, type Announcement } from "@/server/editorial";
import { requireAccount } from "@/server/access";
import { EditorialForm } from "./EditorialForm";
import { Preview } from "./Preview";
import { formatIST, toISTInput } from "@/time";

function AnnouncementEditor({ item }: { item?: Announcement }) {
  return (
    <EditorialForm
      action="announcement"
      label={item ? "Save announcement" : "Create announcement"}
    >
      {item && <input type="hidden" name="id" value={item.id} />}
      <label>
        Title
        <input
          name="title"
          required
          maxLength={120}
          defaultValue={item?.title}
        />
      </label>
      <label>
        Announcement
        <textarea
          name="body"
          required
          maxLength={4000}
          defaultValue={item?.body}
        />
      </label>
      <label>
        Audience
        <select name="audience" defaultValue={item?.audience ?? "public"}>
          <option value="public">Public</option>
          <option value="campus">Campus</option>
        </select>
      </label>
      <label>
        Publish at (IST)
        <input
          type="datetime-local"
          name="publish_at"
          required
          defaultValue={toISTInput(item?.publish_at)}
        />
      </label>
    </EditorialForm>
  );
}
const titles = {
  announcements: "Announcements",
  features: "Features",
  moderation: "Moderation",
} as const;
export async function EditorialAdmin({
  section,
  page,
}: {
  section: keyof typeof titles;
  page: number;
}) {
  await requireAccount("admin");
  const data = await editorial("admin", page);
  const rows = section === "moderation" ? data.reports : data[section];
  return (
    <Preview area="admin" title={titles[section]} section="Administration">
      {section === "announcements" && (
        <>
          <h2>New announcement</h2>
          <AnnouncementEditor />
          {data.announcements.slice(0, 20).map((item) => (
            <article className="admin-section" key={item.id}>
              <h2>{item.title}</h2>
              <p className="eyebrow">{item.audience} · {formatIST(item.publish_at)}</p>
              {item.retracted ? (
                <p>Retracted</p>
              ) : (
                <>
                  <AnnouncementEditor item={item} />
                  <EditorialForm action="retract" label="Retract">
                    <input type="hidden" name="id" value={item.id} />
                  </EditorialForm>
                </>
              )}
            </article>
          ))}
        </>
      )}
      {section === "features" && (
        <>
          <EditorialForm action="feature" label="Save selection">
            <label>
              Photograph ID (from its page URL)
              <input name="id" required />
            </label>
            <label>
              Placement
              <select name="kind">
                <option value="featured">Featured photograph</option>
                <option value="capture">Capture of the Day</option>
              </select>
            </label>
            <label>
              Date (IST)
              <input type="date" name="day" />
            </label>
          </EditorialForm>
          {data.features.slice(0, 20).map((item) => (
            <article key={item.post}>
              <Link href={`/photos/${item.post}`}>
                {item.kind} · {item.day}
              </Link>
              <EditorialForm action="unfeature" label="Remove selection">
                <input type="hidden" name="id" value={item.post} />
              </EditorialForm>
            </article>
          ))}
        </>
      )}
      {section === "moderation" && (
        <>
          {data.reports.slice(0, 20).map((item) => (
            <article className="admin-section" key={item.id}>
              <h2>{item.comment ? "Comment report" : "Photograph report"}</h2>
              <p>{item.reason}</p>
              <Link href={`/photos/${item.post}`}>
                Open reported photograph
              </Link>
              {(item.resolved ? (item.can_restore ? ["restore"] : []) : ["hide", "dismiss"]).map(
                (action) => (
                  <EditorialForm
                    key={action}
                    action={action}
                    label={
                      action === "hide"
                        ? "Hide content"
                        : action === "dismiss"
                          ? "Dismiss report"
                          : "Restore content"
                    }
                  >
                    <input type="hidden" name="id" value={item.id} />
                    <label>
                      Decision reason
                      <input name="reason" required maxLength={500} />
                    </label>
                  </EditorialForm>
                ),
              )}
            </article>
          ))}
          <h2>Recent audit history</h2>
          <ul>
            {data.audit.map((event, index) => (
              <li key={index}>
                {event.action} · {formatIST(event.created)} {event.reason}
              </li>
            ))}
          </ul>
        </>
      )}
      {!rows.length && <p>No records on this page.</p>}
      <nav aria-label="Admin pages">
        {page > 0 && (
          <Link href={`/admin/${section}?page=${page - 1}`}>Previous page</Link>
        )}
        {rows.length > 20 && (
          <Link href={`/admin/${section}?page=${page + 1}`}>Next page</Link>
        )}
      </nav>
    </Preview>
  );
}
