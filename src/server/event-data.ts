import "server-only";
import { randomUUID } from "node:crypto";
import { request, session } from "./access";

export type EventArea = "public" | "student" | "admin";
export type RegistrationStatus = "confirmed" | "waitlisted" | "cancelled";
export type Attendee = {
  member: string;
  username: string;
  display_name: string;
  status: RegistrationStatus;
  attendance: "pending" | "present" | "absent";
  queued_at: string;
};
export type ClubEvent = {
  id: string;
  title: string;
  kind: "workshop" | "photowalk" | "other";
  description: string;
  venue: string;
  schedule: string;
  poster_image: string | null;
  poster?: string | null;
  opens: string;
  deadline: string;
  starts: string;
  ends: string;
  capacity: number;
  stage: "draft" | "scheduled" | "cancelled" | "archived";
  remaining: number;
  can_register: boolean;
  can_withdraw: boolean;
  mine: {
    status: RegistrationStatus;
    attendance: Attendee["attendance"];
    position: number | null;
  } | null;
  revision?: number;
  attendees?: Attendee[];
  audit?: { action: string; created: string; actor: string }[];
};
export function newEventOperation() {
  return randomUUID();
}
export async function readEvents(
  scope: EventArea,
  page = 0,
): Promise<ClubEvent[]> {
  const viewer = scope === "public" ? null : await session();
  const response = await request("data", "rpc/event_view", viewer?.token, {
    scope,
    page,
  });
  if (!response.ok) throw Error("Could not load events.");
  return response.json();
}
export async function upcomingEvents() {
  const events = await readEvents("public");
  return events
    .filter((event) => Date.parse(event.starts) >= Date.now())
    .slice(0, 3);
}
export async function readEvent(
  scope: EventArea,
  id: string,
  page = 0,
): Promise<{ event: ClubEvent | null; observedAt: number }> {
  const viewer = scope === "public" ? null : await session();
  const response = await request("data", "rpc/event_view", viewer?.token, {
    scope,
    event_id: id,
    page,
  });
  if (!response.ok) throw Error("Could not load the event.");
  return { event: await response.json(), observedAt: Date.now() };
}
