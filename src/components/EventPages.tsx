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
import { toISTInput } from "@/time";
import styles from "./ActivityPages.module.css";
import { ActivityImage } from "./ActivityImage";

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
function calendarDate(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return { day: "—", month: "Date", year: "", time: "" };
  const parts = new Intl.DateTimeFormat("en-IN", {
    day: "2-digit", month: "short", year: "numeric", hour: "numeric", minute: "2-digit",
    hour12: true, timeZone: "Asia/Kolkata",
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((entry) => entry.type === type)?.value ?? "";
  return {
    day: part("day"), month: part("month"), year: part("year"),
    time: `${part("hour")}:${part("minute")} ${part("dayPeriod")}`,
  };
}
function pageNumber(value?: string) {
  return Math.min(10000, Math.max(0, Number.parseInt(value ?? "0", 10) || 0));
}
function EventPoster({ event }: { event: ClubEvent }) {
  if (!event.poster_image) return null;
  // The protected media endpoint checks current photograph visibility on every request.
  return <ActivityImage className={styles.poster} src={`/media/${event.poster_image}/large`} alt={`Poster for ${event.title}`} fit="cover" />;
}
export function EventCards({
  events,
  area,
}: {
  events: ClubEvent[];
  area: EventArea;
}) {
  return (
    <ol className={styles.eventCalendar} data-event-layout="calendar">
      {events.map((event) => {
        const date = calendarDate(event.starts);
        return (
          <li className={styles.eventCalendarRow} data-kind={event.kind} key={event.id}>
            <time className={styles.calendarDate} dateTime={event.starts} aria-label={eventDate(event.starts)}>
              <span className={styles.calendarDay}>{date.day}</span>
              <span className={styles.calendarMonth}>{date.month}</span>
              <span className={styles.calendarYear}>{date.year}</span>
              {date.time && <span className={styles.calendarTime}>{date.time} IST</span>}
            </time>
            <div className={styles.eventCalendarBody}>
              <span className={styles.eventKind} data-kind={event.kind}>{kinds[event.kind]}</span>
              <h2><Link href={`${roots[area]}/${event.id}`}>{event.title}</Link></h2>
              <p className={styles.eventCalendarMeta}>{event.venue}{event.schedule ? ` · ${event.schedule}` : ""}</p>
              {event.poster_image && <EventPoster event={event} />}
            </div>
            <div className={styles.eventCalendarAside}>
              <span className={styles.status} data-stage={event.stage}>{event.stage}</span>
              <p className={styles.eventAvailability}>
                {event.stage === "scheduled"
                  ? `${event.remaining} ${event.remaining === 1 ? "place" : "places"} available`
                  : event.stage}
              </p>
              {event.mine && <p className={styles.eventRegistration}>Your registration: {event.mine.status}{event.mine.attendance !== "pending" ? ` · ${event.mine.attendance}` : ""}</p>}
              <Link className={styles.eventDetailsLink} href={`${roots[area]}/${event.id}`}>Event details <span aria-hidden="true">↗</span></Link>
            </div>
          </li>
        );
      })}
    </ol>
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
    <Preview area={area} title="Events" section="Events" editorial compact>
      <p className={styles.introduction}>{descriptions[area]}</p>
      {area === "admin" && <EventSettings />}
      <div className={styles.calendarHeading}>
        <span>CLUB CALENDAR</span>
        <h2>{area === "student" ? "Upcoming events and history" : "Activities at SIT Pune"}</h2>
      </div>
      {events.length ? (
        <EventCards area={area} events={events.slice(0, 20)} />
      ) : (
        <p className={styles.emptyState}>No events on this page.</p>
      )}
      <nav aria-label="Event pages" className={styles.pagination}>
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
            Registration opens (IST)
            <input
              name="opens"
              type="datetime-local"
              required
              defaultValue={toISTInput(event?.opens)}
            />
          </label>
          <label>
            Registration deadline (IST)
            <input
              name="deadline"
              type="datetime-local"
              required
              defaultValue={toISTInput(event?.deadline)}
            />
          </label>
          <label>
            Event starts (IST)
            <input
              name="starts"
              type="datetime-local"
              required
              defaultValue={toISTInput(event?.starts)}
            />
          </label>
          <label>
            Event ends (IST)
            <input
              name="ends"
              type="datetime-local"
              required
              defaultValue={toISTInput(event?.ends)}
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
    <Preview area={area} title={event.title} section="Events" editorial>
      <Link className={styles.backLink} href={roots[area]}>All events</Link>
      <section className={`contest-section contest-intro ${styles.detailIntro}`}>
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
          <span className={styles.status} data-stage={event.stage}>{event.stage}</span>{" "}
          {event.remaining} of {event.capacity} places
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
