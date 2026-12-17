import "server-only";
import { request, session } from "./access";
import type { Contest, ContestArea, ContestSummary } from "@/contests";

type ContestProcedure =
  | "contest_view"
  | "contest_apply"
  | "contest_operation"
  | "contest_claim"
  | "contest_media";
export function contestRequest(
  name: ContestProcedure,
  args: object,
  token?: string,
) {
  return request("data", "rpc/" + name, token, args);
}
export async function listContests(area: ContestArea, page: number) {
  const response = await contestRequest(
    "contest_view",
    { area, page },
    area === "public" ? undefined : (await session())?.token,
  );
  if (!response.ok) throw Error("Could not load contests.");
  return response.json() as Promise<ContestSummary[]>;
}
export async function readContest(area: ContestArea, id: string) {
  const response = await contestRequest(
    "contest_view",
    { area, event_id: id },
    area === "public" ? undefined : (await session())?.token,
  );
  if (!response.ok) throw Error("Could not load the contest.");
  const contest: Contest | null = await response.json();
  return contest ? { ...contest, observedAt: Date.now() } : null;
}
