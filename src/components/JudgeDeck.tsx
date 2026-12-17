"use client";
import { useRef, useState, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import type { Contest, JudgingEntry } from "@/contests";
import { ContestImage } from "./ContestImage";
import { contestAction, contestError } from "./contest-client";

export function JudgeDeck({
  contest,
  entries,
}: {
  contest: Contest;
  entries: JudgingEntry[];
}) {
  const [position, setPosition] = useState(0);
  const [zoom, setZoom] = useState(1);
  const dialog = useRef<HTMLDialogElement>(null);
  const index = Math.min(position, entries.length - 1);
  const entry = entries[index];
  if (!entry) return null;
  function move(delta: number) {
    setPosition(Math.min(entries.length - 1, Math.max(0, index + delta)));
    setZoom(1);
  }
  function scale(delta: number) {
    setZoom((value) => Math.min(3, Math.max(1, value + delta)));
  }
  function shortcuts(event: KeyboardEvent) {
    if (
      event.target instanceof HTMLInputElement ||
      event.target instanceof HTMLTextAreaElement
    )
      return;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      move(-1);
    }
    if (event.key === "ArrowRight") {
      event.preventDefault();
      move(1);
    }
    if (event.key === "+" || event.key === "=") {
      event.preventDefault();
      scale(0.5);
    }
    if (event.key === "-") {
      event.preventDefault();
      scale(-0.5);
    }
  }
  const controls = () => (
    <div className="contest-controls">
      <button type="button" onClick={() => move(-1)} disabled={index === 0}>
        Previous entry
      </button>
      <button
        type="button"
        onClick={() => move(1)}
        disabled={index === entries.length - 1}
      >
        Next entry
      </button>
      <button type="button" onClick={() => scale(0.5)} disabled={zoom >= 3}>
        Zoom in
      </button>
      <button type="button" onClick={() => scale(-0.5)} disabled={zoom <= 1}>
        Zoom out
      </button>
      <span role="status">
        Entry {index + 1} of {entries.length} · {Math.round(100 * zoom)}% zoom
      </span>
    </div>
  );
  const photograph = () => (
    <div
      className="judge-frame"
      role="region"
      tabIndex={0}
      aria-label="Scrollable judging photograph"
    >
      <div style={{ width: zoom * 100 + "%" }}>
        <ContestImage
          purpose="judge"
          id={entry.id}
          alt={`Judging photograph ${index + 1}`}
          eager
        />
      </div>
    </div>
  );
  return (
    <div className="judge-deck">
      <p>
        {contest.blind
          ? "Blind judging is enabled."
          : "Photographer details are visible."}{" "}
        Use arrow keys to navigate and plus or minus to zoom when the photograph
        controls have focus.
      </p>
      <section aria-label="Judging photographs" onKeyDown={shortcuts}>
        {controls()}
        {photograph()}
        <button type="button" onClick={() => dialog.current?.showModal()}>
          Full-screen photograph
        </button>
      </section>
      <dialog
        ref={dialog}
        className="judge-dialog"
        aria-label="Full-screen judging photograph"
        onKeyDown={shortcuts}
      >
        <div className="judge-modal">
          <button type="button" onClick={() => dialog.current?.close()}>
            Close full screen
          </button>
          {controls()}
          {photograph()}
        </div>
      </dialog>
      {entry.photographer && <p>{entry.photographer}</p>}
      {entry.caption && <p>{entry.caption}</p>}
      <JudgeCard key={entry.id} contest={contest} entry={entry} />
    </div>
  );
}
function JudgeCard({
  contest,
  entry,
}: {
  contest: Contest;
  entry: JudgingEntry;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState({ text: "", error: false });
  const [version, setVersion] = useState(entry.version);
  return (
    <form
      className="identity contest-section"
      onSubmit={async (event) => {
        event.preventDefault();
        if (busy) return;
        const submitter = (event.nativeEvent as SubmitEvent)
          .submitter as HTMLButtonElement | null;
        const fields = new FormData(event.currentTarget);
        const scoring = submitter?.value === "score";
        const values = fields.getAll("mark");
        if (scoring && values.some((value) => value === "")) {
          setFeedback({
            text: "Enter a score for every criterion.",
            error: true,
          });
          return;
        }
        setBusy(true);
        try {
          const result = await contestAction<{ version: number }>(
            contest.id,
            "score",
            {
              entry: entry.id,
              note: fields.get("note"),
              shortlisted: fields.has("shortlist"),
              version,
              ...(scoring ? { marks: values.map(Number) } : {}),
            },
          );
          setVersion(result.version);
          setFeedback({
            text: scoring ? "Scorecard saved." : "Private notes saved.",
            error: false,
          });
          router.refresh();
        } catch (reason) {
          setFeedback({ text: contestError(reason), error: true });
        } finally {
          setBusy(false);
        }
      }}
    >
      <h3>Independent scorecard</h3>
      <p>{entry.marks ? "Scorecard submitted" : "Scorecard outstanding"}</p>
      <fieldset disabled={busy}>
        {contest.rubric.map((criterion, index) => (
          <label key={criterion.label}>
            {criterion.label} (0–{criterion.max})
            <input
              name="mark"
              type="number"
              min={0}
              max={criterion.max}
              step={1}
              defaultValue={entry.marks?.[index]}
            />
          </label>
        ))}
        <label>
          Private notes
          <textarea
            name="note"
            rows={3}
            maxLength={2000}
            defaultValue={entry.note}
          />
        </label>
        <label className="confirm">
          <input
            type="checkbox"
            name="shortlist"
            defaultChecked={entry.shortlisted}
          />{" "}
          Shortlist entry
        </label>
        <div className="contest-controls">
          <button type="submit" value="score" className="cta">
            Save scores
          </button>
          <button type="submit" value="note" formNoValidate>
            Save notes and shortlist
          </button>
        </div>
      </fieldset>
      <p role={feedback.error ? "alert" : "status"}>{feedback.text}</p>
    </form>
  );
}
