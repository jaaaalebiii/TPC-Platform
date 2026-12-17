export type ContestArea = "public" | "student" | "admin";
export type ContestStage =
  | "draft"
  | "scheduled"
  | "judging"
  | "approved"
  | "published"
  | "cancelled"
  | "archived";
export type Criterion = { label: string; max: number; weight: number };
export type ContestSummary = {
  id: string;
  name: string;
  theme: string;
  opens: string;
  closes: string;
  stage: ContestStage;
  assigned?: boolean;
  attempts?: number;
};
export type ContestUpload = {
  operation: string;
  entry: string | null;
  file: string | null;
  state: "closed" | "ready" | "pending";
  hash: string | null;
  size: number | null;
};
export type ContestEntry = {
  id: string;
  caption: string;
  consent: boolean;
  ready: boolean;
  withdrawn: boolean;
  pending: ContestUpload | null;
};
export type JudgingEntry = {
  id: string;
  caption: string | null;
  photographer: string | null;
  marks: number[] | null;
  note: string;
  shortlisted: boolean;
  version: number;
};
export type Contest = ContestSummary & {
  observedAt?: number;
  rules: string;
  eligibility: "campus" | "invite";
  blind: boolean;
  rubric: Criterion[];
  limit: number;
  capacity: number;
  canEnter: boolean;
  published: string | null;
  entries?: ContestEntry[];
  judging?: JudgingEntry[];
  revision?: number;
  roster?: { username: string; kind: "judge" | "invite" }[];
  ranking?: {
    entry: string;
    total: number | null;
    missing: number;
    priority: number | null;
  }[];
  results?: {
    rank: number;
    total: number;
    mine: boolean;
    image: string | null;
    caption: string | null;
    photographer: string | null;
  }[];
  audit?: {
    actor: string | null;
    event: string;
    at: string;
    detail: { order?: string[]; reason?: string };
  }[];
};
export function contestDate(value: string) {
  return (
    new Intl.DateTimeFormat("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Kolkata",
    }).format(new Date(value)) + " IST"
  );
}
