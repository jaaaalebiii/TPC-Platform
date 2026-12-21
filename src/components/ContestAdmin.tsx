"use client";
import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { contestDate, type Contest, type Criterion } from "@/contests";
import { contestAction, contestError } from "./contest-client";
import { ContestImage } from "./ContestImage";
import { fromISTInput, toISTInput } from "@/time";

const openingCriterion = { label: "Visual impact", max: 10, weight: 1 };
export function ContestSettings({ contest }: { contest?: Contest }) {
  const router = useRouter();
  const operation = useRef<string | null>(null);
  const [criteria, setCriteria] = useState<Criterion[]>(
    contest?.rubric ?? [openingCriterion],
  );
  const [feedback, setFeedback] = useState({ text: "", error: false });
  const [busy, setBusy] = useState(false);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setFeedback({ text: "Saving competition…", error: false });
    const form = new FormData(event.currentTarget);
    const data = Object.fromEntries(form);
    try {
      operation.current ??= crypto.randomUUID();
      const result = await contestAction<{ id: string }>(
        contest?.id ?? null,
        contest ? "configure" : "create",
        {
          ...data,
          operation: operation.current,
          revision: contest?.revision,
          opens: fromISTInput(String(data.opens)),
          closes: fromISTInput(String(data.closes)),
          blind: form.has("blind"),
          rubric: criteria,
        },
      );
      if (!contest) router.push(`/admin/contests/${result.id}`);
      setFeedback({ text: "Competition saved.", error: false });
      router.refresh();
    } catch (reason) {
      setFeedback({ text: contestError(reason), error: true });
    } finally {
      setBusy(false);
    }
  }
  function criterion(index: number, change: Partial<Criterion>) {
    setCriteria((items) =>
      items.map((item, i) => (i === index ? { ...item, ...change } : item)),
    );
  }
  return (
    <details className="contest-section">
      <summary>
        {contest ? "Edit contest settings" : "Create a competition"}
      </summary>
      <form className="identity contest-form" onSubmit={save}>
        <fieldset disabled={busy}>
          <section className="form-section"><h2>Identity and rules</h2>
          <label>
            Contest name
            <input
              name="name"
              required
              maxLength={100}
              defaultValue={contest?.name}
            />
          </label>
          <label>
            Theme
            <input
              name="theme"
              required
              maxLength={300}
              defaultValue={contest?.theme}
            />
          </label>
          <label>
            Rules
            <textarea
              name="rules"
              required
              maxLength={6000}
              rows={4}
              defaultValue={contest?.rules}
            />
          </label>
          <label>
            Eligibility
            <select
              name="eligibility"
              defaultValue={contest?.eligibility ?? "campus"}
            >
              <option value="campus">Verified campus accounts</option>
              <option value="invite">Explicit invitations</option>
            </select>
          </label>
          </section>
          <section className="form-section"><h2>Entry window and limits</h2>
          <div className="contest-pair">
            <label>
              Opens (IST)
              <input
                name="opens"
                type="datetime-local"
                required
                defaultValue={toISTInput(contest?.opens)}
              />
            </label>
            <label>
              Closes (IST)
              <input
                name="closes"
                type="datetime-local"
                required
                defaultValue={toISTInput(contest?.closes)}
              />
            </label>
            <label>
              Entries per participant
              <input
                name="limit"
                type="number"
                min={1}
                max={10}
                required
                defaultValue={contest?.limit ?? 1}
              />
            </label>
            <label>
              Total contest capacity
              <input
                name="capacity"
                type="number"
                min={1}
                max={500}
                required
                defaultValue={contest?.capacity ?? 100}
              />
            </label>
          </div>
          </section>
          <section className="form-section"><h2>Judging</h2>
          <label className="confirm">
            <input
              name="blind"
              type="checkbox"
              defaultChecked={contest?.blind ?? true}
            />{" "}
            Use blind judging
          </label>
          <h2>Scoring rubric</h2>
          <p>Set a point maximum and relative weight for each criterion. Scoring rules lock when judging begins.</p>
          {criteria.map((item, index) => (
            <fieldset key={index} className="contest-criterion">
              <legend>Criterion {index + 1}</legend>
              <label>
                Label
                <input
                  required
                  maxLength={60}
                  value={item.label}
                  onChange={(event) =>
                    criterion(index, { label: event.target.value })
                  }
                />
              </label>
              <label>
                Maximum points
                <input
                  required
                  type="number"
                  min={1}
                  max={100}
                  value={item.max || ""}
                  onChange={(event) =>
                    criterion(index, { max: Number(event.target.value) })
                  }
                />
              </label>
              <label>
                Weight
                <input
                  required
                  type="number"
                  min={1}
                  max={100}
                  value={item.weight || ""}
                  onChange={(event) =>
                    criterion(index, { weight: Number(event.target.value) })
                  }
                />
              </label>
              {criteria.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setCriteria((previous) =>
                      previous.filter((_, i) => i !== index),
                    )
                  }
                >
                  Remove criterion {index + 1}
                </button>
              )}
            </fieldset>
          ))}
          {criteria.length < 8 && (
            <button
              type="button"
              onClick={() =>
                setCriteria((previous) => [
                  ...previous,
                  { label: "", max: 10, weight: 1 },
                ])
              }
            >
              Add criterion
            </button>
          )}
          </section>
          <button className="cta">
            {contest ? "Save contest settings" : "Create draft"}
          </button>
        </fieldset>
        <p role={feedback.error ? "alert" : "status"}>{feedback.text}</p>
      </form>
    </details>
  );
}
const labels: Record<string, string> = {
  schedule: "Schedule competition",
  start: "Start judging",
  approve: "Approve result snapshot",
  publish: "Publish results",
  archive: "Archive competition",
  cancel: "Cancel competition",
};
export function ContestAdmin({ contest }: { contest: Contest }) {
  const router = useRouter();
  const [feedback, setFeedback] = useState({ text: "", error: false });
  const [busy, setBusy] = useState(false);
  const beforeOpens = (contest.observedAt ?? 0) < Date.parse(contest.opens);
  const beforeDeadline = (contest.observedAt ?? 0) < Date.parse(contest.closes);
  const editable =
    contest.stage === "draft" || (contest.stage === "scheduled" && beforeOpens);
  const rosterOpen = ["draft", "scheduled"].includes(contest.stage);
  const transition =
    contest.stage === "draft"
      ? "schedule"
      : contest.stage === "scheduled"
        ? "start"
        : contest.stage === "judging"
          ? "approve"
          : contest.stage === "approved"
            ? "publish"
            : ["published", "cancelled"].includes(contest.stage)
              ? "archive"
              : null;
  const ranking = contest.ranking ?? [];
  const ties = new Map<number, string[]>();
  for (const row of ranking) {
    if (row.total !== null)
      ties.set(row.total, [...(ties.get(row.total) ?? []), row.entry]);
  }
  async function change(action: string, payload: object = {}) {
    if (busy) return;
    setBusy(true);
    setFeedback({ text: "Saving…", error: false });
    try {
      await contestAction(contest.id, action, payload);
      setFeedback({ text: "Saved.", error: false });
      router.refresh();
    } catch (reason) {
      setFeedback({ text: contestError(reason), error: true });
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="contest-admin">
      {editable && <ContestSettings key={contest.revision} contest={contest} />}
      <section className="contest-section" aria-label="Contest lifecycle">
        <h2>Lifecycle</h2>
        <div className="flex flex-wrap gap-4">
          {transition && (
            <button
              className="cta"
              type="button"
              disabled={busy || (transition === "start" && beforeDeadline)}
              onClick={() => {
                if (
                  transition === "publish" &&
                  !window.confirm("Publish the approved results now?")
                )
                  return;
                void change(transition);
              }}
            >
              {labels[transition]}
            </button>
          )}
          {["draft", "scheduled", "judging", "approved"].includes(
            contest.stage,
          ) && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (
                  window.confirm(
                    "Cancel this competition? New submissions or scores will close.",
                  )
                )
                  void change("cancel");
              }}
            >
              Cancel competition
            </button>
          )}
        </div>
        {transition === "start" && beforeDeadline && (
          <p>Judging can begin after the deadline.</p>
        )}
        <p role={feedback.error ? "alert" : "status"}>{feedback.text}</p>
      </section>
      <section className="contest-section" aria-label="Contest roster">
        <h2>Judges and invitations</h2>
        {rosterOpen && (
          <form
            className="identity"
            onSubmit={(event) => {
              event.preventDefault();
              const values = new FormData(event.currentTarget);
              void change(String(values.get("kind")), {
                username: values.get("username"),
                enabled: true,
              });
            }}
          >
            <label>
              Verified member username
              <input name="username" required maxLength={32} />
            </label>
            <label>
              Contest assignment
              <select name="kind">
                <option value="judge">Judge</option>
                {editable && <option value="invite">Invite to enter</option>}
              </select>
            </label>
            <button type="submit" disabled={busy}>
              Add to contest
            </button>
          </form>
        )}
        <ul>
          {contest.roster?.map((item) => (
            <li key={item.kind + item.username}>
              {item.username} · {item.kind}{" "}
              {rosterOpen && (item.kind === "judge" || editable) && (
                <button
                  disabled={busy}
                  type="button"
                  onClick={() =>
                    void change(item.kind, {
                      username: item.username,
                      enabled: false,
                    })
                  }
                >
                  Remove {item.username}
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>
      {["judging", "approved"].includes(contest.stage) && (
        <section className="contest-section" aria-label="Result review">
          <h2>Result review</h2>
          {!ranking.length && <p>No eligible submissions.</p>}
          <ul>
            {ranking.map((row) => (
              <li key={row.entry}>
                Entry {row.entry.slice(0, 8)} ·{" "}
                {row.total === null
                  ? `${row.missing} outstanding scorecard(s)`
                  : `${row.total.toFixed(2)} / 100`}
                {row.priority !== null && ` · Tie priority ${row.priority}`}
              </li>
            ))}
          </ul>
          {contest.stage === "judging" &&
            ranking.every((row) => row.missing === 0) &&
            [...ties]
              .filter(([, entry]) => entry.length > 1)
              .map(([total, entries]) => (
                <form
                  className="identity"
                  key={total}
                  onSubmit={(event) => {
                    event.preventDefault();
                    const data = new FormData(event.currentTarget);
                    const order = data.getAll("order").map(String);
                    void change("tie", { order, reason: data.get("reason") });
                  }}
                >
                  <h3>Resolve tie at {total.toFixed(2)}</h3>
                  <div className="contest-grid">
                    {entries.map((id) => (
                      <figure key={id}>
                        <ContestImage
                          purpose="tie"
                          id={id}
                          alt={`Anonymous entry ${id.slice(0, 8)}`}
                        />
                        <figcaption>Entry {id.slice(0, 8)}</figcaption>
                      </figure>
                    ))}
                  </div>
                  {entries.map((id, index) => (
                    <label key={id}>
                      Priority {index + 1}
                      <select name="order" defaultValue={id} required>
                        {entries.map((choice) => (
                          <option key={choice} value={choice}>
                            Entry {choice.slice(0, 8)}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                  <label>
                    Reason for tie decision
                    <textarea name="reason" required maxLength={1000} />
                  </label>
                  <button className="cta" disabled={busy}>
                    Record tie decision
                  </button>
                </form>
              ))}
        </section>
      )}
      <section className="contest-section">
        <h2>Audit history</h2>
        <ol>
          {contest.audit?.map((record, index) => (
            <li key={record.at + index}>
              {contestDate(record.at)} · {record.actor ?? "Committee"} ·{" "}
              {record.event.replaceAll("_", " ")}
              {record.detail.reason && (
                <p>
                  {record.detail.reason} ·{" "}
                  {record.detail.order?.map((id) => id.slice(0, 8)).join(", ")}
                </p>
              )}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
