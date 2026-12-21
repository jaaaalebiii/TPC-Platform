import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAccount } from "@/server/access";
import {
  readEvents,
  readEvent,
  newEventOperation,
  type ClubEvent,
  type EventArea,
  type Attendee,
} from "@/server/event-data";
import { saveEvent } from "@/server/event-action";
import { EditorialForm } from "./EditorialForm";
import { Preview } from "./Preview";
import { isUuid } from "@/photography";
import { eventDate } from "@/events";

const roots = {
  public: "/events",
  student: "/student/events",
  admin: "/admin/events",
} as const;
const descriptions = {
  public: "Browse upcoming workshops, photowalks and club events.",
  student: "Register for upcoming events and review your registration history.",
  admin: "Manage events, registrations, waitlists and attendance.",
};
const kinds = {
  workshop: "Workshop",
  photowalk: "Photowalk",
  other: "Club event",
};
function pageNumber(value?: string) {
  return Math.min(10000, Math.max(0, Number.parseInt(value ?? "0", 10) || 0));
}
function EventPoster({ event }: { event: ClubEvent }) {
  if (!event.poster_image) return null;
  // The protected media endpoint checks current photograph visibility on every request.
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className="contest-image"
      src={`/media/${event.poster_image}/large`}
      loading="lazy"
      alt={`Poster for ${event.title}`}
    />
  );
}
export function EventCards({
  events,
  area,
}: {
  events: ClubEvent[];
  area: EventArea;
}) {
  return (
    <div className="contest-grid">
      {events.map((event) => (
        <article className="contest-card" key={event.id}>
          <EventPoster event={event} />
          <h2>
            <Link href={`${roots[area]}/${event.id}`}>{event.title}</Link>
          </h2>
          <p>
            {kinds[event.kind]} · {eventDate(event.starts)}
          </p>
          <p>{event.venue}</p>
          <p>
            {event.stage === "scheduled"
              ? `${event.remaining} places available`
              : event.stage}
          </p>
          {event.mine && (
            <p>
              Your registration: {event.mine.status}
              {event.mine.attendance !== "pending"
                ? ` · ${event.mine.attendance}`
                : ""}
            </p>
          )}
        </article>
      ))}
    </div>
  );
}
export async function EventList({
  area,
  search,
}: {
  area: EventArea;
  search: Promise<{ page?: string }>;
}) {
  if (area !== "public") await requireAccount(area);
  const page = pageNumber((await search).page);
  const events = await readEvents(area, page);
  return (
    <Preview area={area} title="Events" section="Events">
      <p className="prose">{descriptions[area]}</p>
      {area === "admin" && <EventSettings />}
      <h2>
        {area === "student" ? "Upcoming events and history" : "Club events"}
      </h2>
      {events.length ? (
        <EventCards area={area} events={events.slice(0, 20)} />
      ) : (
        <p>No events on this page.</p>
      )}
      <nav aria-label="Event pages" className="flex gap-4">
        {page > 0 && (
          <Link href={`${roots[area]}?page=${page - 1}`}>Previous page</Link>
        )}
        {events.length > 20 && (
          <Link href={`${roots[area]}?page=${page + 1}`}>Next page</Link>
        )}
      </nav>
    </Preview>
  );
}

function utc(value?: string) {
  return value ? new Date(value).toISOString().slice(0, 16) : undefined;
}
function EventSettings({ event }: { event?: ClubEvent }) {
  return (
    <details className="contest-section">
      <summary>{event ? "Edit event" : "Create an event"}</summary>
      <EditorialForm
        action={event ? "edit" : "create"}
        handler={saveEvent}
        label={event ? "Save event" : "Create draft"}
      >
        {event ? (
          <>
            <input type="hidden" name="id" value={event.id} />
            <input type="hidden" name="revision" value={event.revision} />
          </>
        ) : (
          <input type="hidden" name="operation" value={newEventOperation()} />
        )}
        <label>
          Event title
          <input
            name="title"
            required
            maxLength={120}
            defaultValue={event?.title}
          />
        </label>
        <label>
          Event type
          <select name="kind" defaultValue={event?.kind ?? "workshop"}>
            <option value="workshop">Workshop</option>
            <option value="photowalk">Photowalk</option>
            <option value="other">Other club event</option>
          </select>
        </label>
        <label>
          Description
          <textarea
            name="description"
            required
            maxLength={4000}
            rows={4}
            defaultValue={event?.description}
          />
        </label>
        <label>
          Venue
          <input
            name="venue"
            required
            maxLength={300}
            defaultValue={event?.venue}
          />
        </label>
        <label>
          Schedule
          <textarea
            name="schedule"
            required
            maxLength={3000}
            rows={3}
            defaultValue={event?.schedule}
          />
        </label>
        <label>
          Poster photograph ID (optional)
          <input name="poster" defaultValue={event?.poster ?? ""} />
        </label>
        <p>
          For a poster, use the ID from a public photograph page whose creator
          has allowed editorial features.{" "}
          <Link href="/student/upload">Upload a photograph</Link>.
        </p>
        <div className="contest-pair">
          <label>
            Registration opens (UTC)
            <input
              name="opens"
              type="datetime-local"
              required
              defaultValue={utc(event?.opens)}
            />
          </label>
          <label>
            Registration deadline (UTC)
            <input
              name="deadline"
              type="datetime-local"
              required
              defaultValue={utc(event?.deadline)}
            />
          </label>
          <label>
            Event starts (UTC)
            <input
              name="starts"
              type="datetime-local"
              required
              defaultValue={utc(event?.starts)}
            />
          </label>
          <label>
            Event ends (UTC)
            <input
              name="ends"
              type="datetime-local"
              required
              defaultValue={utc(event?.ends)}
            />
          </label>
          <label>
            Capacity
            <input
              name="capacity"
              type="number"
              required
              min={1}
              max={500}
              defaultValue={event?.capacity ?? 30}
            />
          </label>
        </div>
      </EditorialForm>
    </details>
  );
}
function EventButton({
  id,
  action,
  label,
  children,
}: {
  id: string;
  action: string;
  label: string;
  children?: React.ReactNode;
}) {
  return (
    <EditorialForm action={action} handler={saveEvent} label={label}>
      <input type="hidden" name="id" value={id} />
      {children}
    </EditorialForm>
  );
}
function StudentRegistration({ event }: { event: ClubEvent }) {
  return (
    <section className="contest-section" aria-label="Your registration">
      <h2>Your registration</h2>
      <p>
        {event.mine ? event.mine.status : "No registration yet"}
        {event.mine?.position
          ? ` · Waitlist position ${event.mine.position}`
          : ""}
      </p>
      {event.mine?.attendance && event.mine.attendance !== "pending" && (
        <p>Attendance: {event.mine.attendance}</p>
      )}
      {event.stage === "cancelled" && <p>This event was cancelled.</p>}
      {event.can_register &&
        (!event.mine || event.mine.status === "cancelled") && (
          <EventButton
            action="register"
            label={event.remaining ? "Register" : "Join waitlist"}
            id={event.id}
          />
        )}
      {event.can_withdraw &&
        event.mine &&
        event.mine.status !== "cancelled" && (
          <EventButton
            action="withdraw"
            label="Cancel registration"
            id={event.id}
          />
        )}
      {!event.can_register &&
        (!event.mine || event.mine.status === "cancelled") && (
          <p>Registration is currently closed.</p>
        )}
    </section>
  );
}
function AttendeeCard({
  event,
  person,
  observedAt,
}: {
  event: ClubEvent;
  person: Attendee;
  observedAt: number;
}) {
  return (
    <article className="contest-card">
      <h3>{person.display_name}</h3>
      <p>
        @{person.username} · {person.status}
      </p>
      <p>Attendance: {person.attendance}</p>
      {event.stage === "scheduled" &&
        person.status !== "cancelled" &&
        observedAt < Date.parse(event.starts) && (
          <EventButton
            id={event.id}
            action="remove"
            label="Cancel attendee registration"
          >
            <input type="hidden" name="member" value={person.member} />
          </EventButton>
        )}
      {event.stage === "scheduled" &&
        person.status === "confirmed" &&
        observedAt >= Date.parse(event.starts) && (
          <EventButton
            id={event.id}
            action="attendance"
            label="Save attendance"
          >
            <input type="hidden" name="member" value={person.member} />
            <label>
              Attendance
              <select name="attendance" defaultValue={person.attendance}>
                <option value="pending">Pending</option>
                <option value="present">Present</option>
                <option value="absent">Absent</option>
              </select>
            </label>
          </EventButton>
        )}
    </article>
  );
}
function AdminEvent({
  event,
  observedAt,
  page,
}: {
  event: ClubEvent;
  observedAt: number;
  page: number;
}) {
  const upcoming = observedAt < Date.parse(event.starts);
  return (
    <>
      {(event.stage === "draft" ||
        (event.stage === "scheduled" && upcoming)) && (
        <EventSettings event={event} key={event.revision} />
      )}
      <section className="contest-section" aria-label="Event management">
        <h2>Event management</h2>
        <div className="flex flex-wrap gap-4">
          {event.stage === "draft" && (
            <EventButton
              id={event.id}
              action="schedule"
              label="Schedule event"
            />
          )}
          {(event.stage === "draft" ||
            (event.stage === "scheduled" && upcoming)) && (
            <EventButton id={event.id} action="cancel" label="Cancel event" />
          )}
          {(event.stage === "cancelled" ||
            (event.stage === "scheduled" &&
              observedAt >= Date.parse(event.ends))) && (
            <EventButton id={event.id} action="archive" label="Archive event" />
          )}
        </div>
      </section>
      <section className="contest-section" aria-label="Attendees">
        <h2>Attendees</h2>
        <a className="cta" href={`/api/events/${event.id}/attendees`}>
          Download attendees CSV
        </a>
        {!event.attendees?.length && <p>No registrations on this page.</p>}
        <div className="contest-grid">
          {event.attendees?.slice(0, 20).map((person) => (
            <AttendeeCard
              key={person.member}
              event={event}
              person={person}
              observedAt={observedAt}
            />
          ))}
        </div>
        <nav aria-label="Attendee pages" className="flex gap-4">
          {page > 0 && (
            <Link href={`/admin/events/${event.id}?page=${page - 1}`}>
              Previous attendees
            </Link>
          )}
          {(event.attendees?.length ?? 0) > 20 && (
            <Link href={`/admin/events/${event.id}?page=${page + 1}`}>
              Next attendees
            </Link>
          )}
        </nav>
      </section>
      <section className="contest-section">
        <h2>Recent audit history</h2>
        <ol>
          {event.audit?.map((entry, index) => (
            <li key={index}>
              {eventDate(entry.created)} · {entry.actor} · {entry.action}
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
export async function EventDetail({
  area,
  params,
  search,
}: {
  area: EventArea;
  params: Promise<{ id: string }>;
  search: Promise<{ page?: string }>;
}) {
  if (area !== "public") await requireAccount(area);
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const page = pageNumber((await search).page);
  const { event, observedAt } = await readEvent(area, id, page);
  if (!event) notFound();
  return (
    <Preview area={area} title={event.title} section="Events">
      <Link href={roots[area]}>All events</Link>
      <section className="contest-section contest-intro">
        <EventPoster event={event} />
        <p>
          {kinds[event.kind]} · {event.venue}
        </p>
        <p>
          {eventDate(event.starts)} to {eventDate(event.ends)}
        </p>
        <p>
          Registration opens {eventDate(event.opens)}. Deadline{" "}
          {eventDate(event.deadline)}.
        </p>
        <p>
          Status {event.stage}. {event.remaining} of {event.capacity} places
          available.
        </p>
        <h2>Description</h2>
        <p className="contest-rules">{event.description}</p>
        <h2>Schedule</h2>
        <p className="contest-rules">{event.schedule}</p>
        {area === "public" && (
          <Link className="cta" href={`/student/events/${id}`}>
            Student registration
          </Link>
        )}
      </section>
      {area === "student" && <StudentRegistration event={event} />}
      {area === "admin" && (
        <AdminEvent
          key={event.revision}
          event={event}
          observedAt={observedAt}
          page={page}
        />
      )}
    </Preview>
  );
}
