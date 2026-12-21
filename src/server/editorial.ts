import "server-only";
import { request, session } from "./access";
import type { Post } from "./photo-data";

export type Announcement = {
  id: string;
  title: string;
  body: string;
  audience: string;
  publish_at: string;
  retracted?: boolean;
};
export type Editorial = {
  announcements: Announcement[];
  club: { about: string; committee: string; contact: string } | null;
  features: { post: string; kind: string; day: string }[];
  results: { id: string; name: string }[];
  reports: {
    id: string;
    post: string;
    comment: string | null;
    reason: string;
    resolved: boolean;
    can_restore: boolean;
  }[];
  audit: {
    action: string;
    target: string | null;
    reason: string | null;
    created: string;
  }[];
  stats: Record<string, number>;
};
export async function editorial(
  scope: "public" | "campus" | "admin",
  page = 0,
): Promise<Editorial> {
  const viewer = scope === "public" ? null : await session();
  const res = await request("data", "rpc/editorial_read", viewer?.token, {
    scope,
    page,
  });
  if (!res.ok) throw Error("Could not load club content.");
  return res.json();
}
export async function editorialPhotograph(
  id: string,
): Promise<Post | undefined> {
  const res = await request("data", "rpc/editorial_photograph", undefined, {
    post_id: id,
  });
  if (!res.ok) throw Error("Could not load the featured photograph.");
  return ((await res.json()) as Post[])[0];
}
