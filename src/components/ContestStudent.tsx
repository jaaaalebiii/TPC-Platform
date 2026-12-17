"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import type { Contest, ContestEntry, ContestUpload } from "@/contests";
import { isUuid } from "@/photography";
import {
  contestAction,
  contestError,
  submissionStatus,
} from "./contest-client";
import { validateSelection } from "./photo-selection";
import { sendImage } from "./send-image";
import { ContestImage } from "./ContestImage";
import { JudgeDeck } from "./JudgeDeck";

type SavedOperation = { operation: string; entry: string | null };
type Selected = { file: File; hash: string; url: string };
export function ContestStudent({
  contest,
  account,
}: {
  contest: Contest;
  account: string;
}) {
  const router = useRouter();
  const key = "tpc:contest-upload:" + account + ":" + contest.id;
  const [operation, setOperation] = useState<SavedOperation | null>(null);
  const [reservation, setReservation] = useState<ContestUpload | null>(null);
  const [replacement, setReplacement] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [selection, setSelection] = useState<Selected | null>(null);
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const [progress, setProgress] = useState(0);
  const [feedback, setFeedback] = useState({ text: "", error: false });
  const abort = useRef<AbortController | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const mounted = useRef(true);
  const id = contest.id;
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      abort.current?.abort();
    };
  }, []);
  useEffect(
    () => () => {
      if (selection) URL.revokeObjectURL(selection.url);
    },
    [selection],
  );
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const stored = JSON.parse(
          sessionStorage.getItem(key) ?? "null",
        ) as SavedOperation | null;
        if (
          stored &&
          isUuid(stored.operation) &&
          (isUuid(stored.entry) || stored.entry === null)
        ) {
          const status = await submissionStatus(
            id,
            stored.operation,
            controller.signal,
          );
          if (controller.signal.aborted) return;
          if (status?.state === "closed" || status?.state === "ready") {
            sessionStorage.removeItem(key);
            if (status.state === "ready")
              setFeedback({
                text: "Submission received. Receipt " + status.entry,
                error: false,
              });
          } else {
            setOperation(stored);
            setReplacement(stored.entry);
            setReservation(status);
          }
        }
      } catch (reason) {
        if (!controller.signal.aborted)
          setFeedback({ text: contestError(reason), error: true });
      } finally {
        if (!controller.signal.aborted) setReady(true);
      }
    }
    void load();
    return () => controller.abort();
  }, [key, id]);

  async function choose(input: HTMLInputElement) {
    setSelection(null);
    setFeedback({ text: "", error: false });
    const file = input.files?.[0];
    if (!file) return;
    setChecking(true);
    try {
      const [picked] = await validateSelection(
        [file],
        reservation?.hash ? [reservation.hash] : undefined,
      );
      if (picked && mounted.current)
        setSelection({ ...picked, url: URL.createObjectURL(picked.file) });
    } catch (reason) {
      input.value = "";
      setFeedback({ text: contestError(reason), error: true });
    } finally {
      setChecking(false);
    }
  }
  function clear() {
    sessionStorage.removeItem(key);
    setOperation(null);
    setReservation(null);
    setReplacement(null);
    setSelection(null);
    form.current?.reset();
    setProgress(0);
  }
  function receive(inserted: ContestUpload) {
    clear();
    setFeedback({
      text: "Submission received. Receipt " + inserted.entry,
      error: false,
    });
    router.refresh();
  }
  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (abort.current || !selection || checking || discarding) return;
    const values = new FormData(event.currentTarget);
    const pending = operation ?? {
      operation: crypto.randomUUID(),
      entry: replacement,
    };
    const controller = new AbortController();
    abort.current = controller;
    setBusy(true);
    setFeedback({ text: "Checking submission status…", error: false });
    setProgress(0);
    try {
      sessionStorage.setItem(key, JSON.stringify(pending));
      setOperation(pending);
      let current = await submissionStatus(
        id,
        pending.operation,
        controller.signal,
      );
      if (!current)
        current = await contestAction<ContestUpload>(
          id,
          "reserve",
          {
            ...pending,
            caption: values.get("caption"),
            consent: values.has("consent"),
            judgeConsent: values.has("judgeConsent"),
            judgeIdentity: values.get("judgeIdentity"),
            size: selection.file.size,
            hash: selection.hash,
          },
          controller.signal,
        );
      if (current.state === "ready") {
        receive(current);
        return;
      }
      if (current.state === "closed" || !current.file)
        throw Error("This upload is closed. Start a new submission.");
      setReservation(current);
      if (current.hash !== selection.hash)
        throw Error("Reselect the original photograph to resume.");
      setFeedback({ text: "Uploading photograph…", error: false });
      await sendImage(
        `/api/contests/upload/${id}/${current.file}`,
        selection.file,
        controller.signal,
        (pct) => {
          setProgress(pct);
          if (pct === 100)
            setFeedback({ text: "Processing photograph…", error: false });
        },
      );
      receive(current);
    } catch (reason) {
      if (!controller.signal.aborted)
        setFeedback({ text: contestError(reason), error: true });
    } finally {
      if (abort.current === controller) {
        abort.current = null;
        setBusy(false);
      }
    }
  }
  async function discard() {
    abort.current?.abort();
    abort.current = null;
    setBusy(false);
    setDiscarding(true);
    try {
      if (operation) {
        const result = await contestAction<ContestUpload>(id, "discard", {
          operation: operation.operation,
        });
        if (result.state === "ready") {
          receive(result);
          return;
        }
      }
      clear();
      setFeedback({ text: "Pending upload discarded.", error: false });
      router.refresh();
    } catch (reason) {
      setFeedback({ text: contestError(reason), error: true });
    } finally {
      setDiscarding(false);
    }
  }
  function resume(entry: ContestEntry) {
    if (!entry.pending) return;
    const saved = { operation: entry.pending.operation, entry: entry.id };
    setReservation(entry.pending);
    setOperation(saved);
    setReplacement(entry.id);
    setSelection(null);
    setFeedback({
      text: "Reselect the original file to continue.",
      error: false,
    });
    form.current?.reset();
  }
  return (
    <>
      <section className="contest-section" aria-label="Your submissions">
        <h2>Your submissions</h2>
        {!contest.entries?.length && <p>No submissions yet.</p>}
        <div className="contest-grid">
          {contest.entries?.map((entry) => (
            <article className="contest-card" key={entry.id}>
              <h3>{entry.caption}</h3>
              {entry.ready && (
                <ContestImage
                  purpose="mine"
                  id={entry.id}
                  alt={`Your entry ${entry.id.slice(0, 8)}`}
                />
              )}
              <p>
                {entry.withdrawn
                  ? "Withdrawn"
                  : entry.ready
                    ? "Received"
                    : "Upload incomplete"}
                {entry.ready && entry.pending ? " · Replacement pending" : ""}
              </p>
              <p>Receipt {entry.id}</p>
              {!entry.withdrawn && (
                <EntryActions
                  contest={contest}
                  entry={entry}
                  canChoose={
                    ready && !operation && !busy && !checking && !discarding
                  }
                  onResume={() => resume(entry)}
                  onReplace={() => {
                    setReplacement(entry.id);
                    setSelection(null);
                    form.current?.reset();
                  }}
                />
              )}
            </article>
          ))}
        </div>
      </section>
      {contest.canEnter && (
        <section className="contest-section" aria-label="Submit a photograph">
          <h2>{replacement ? "Update a submission" : "Submit a photograph"}</h2>
          <p>
            One still JPEG, PNG or WebP up to 20 MB per submission. Judges view
            a copy with identifying metadata removed. Your original stays
            private.
          </p>
          {!ready && <p role="status">Checking saved upload…</p>}
          {ready && (
            <form
              className="identity"
              ref={form}
              onSubmit={upload}
              aria-busy={busy || checking || discarding}
            >
              <fieldset disabled={busy || checking || discarding}>
                {!replacement && !reservation && (
                  <>
                    <label>
                      Entry caption
                      <input name="caption" maxLength={300} required />
                    </label>
                    {!contest.blind && <>
                      <label>Name for assigned judges (optional)<input name="judgeIdentity" maxLength={100} /></label>
                      <label className="confirm"><input name="judgeConsent" type="checkbox" /> Share this name and my entry caption with assigned judges for this contest.</label>
                    </>}
                    <label className="confirm">
                      <input name="consent" type="checkbox" /> Show this
                      photograph and caption in the public results gallery if
                      published
                    </label>
                  </>
                )}
                <label>
                  Contest photograph
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                    required={!selection}
                    onChange={(event) => void choose(event.currentTarget)}
                  />
                </label>
                {selection && (
                  <Image
                    src={selection.url}
                    width={240}
                    height={180}
                    unoptimized
                    alt="Submission preview"
                  />
                )}
                <button className="cta" disabled={!selection}>
                  {operation ? "Retry submission" : "Upload submission"}
                </button>
              </fieldset>
              {operation || replacement || selection ? (
                <button
                  type="button"
                  disabled={discarding || checking}
                  onClick={() => void discard()}
                >
                  Discard pending upload
                </button>
              ) : null}
              {busy && (
                <progress
                  aria-label="Submission progress"
                  max={100}
                  value={progress}
                />
              )}
            </form>
          )}
        </section>
      )}
      <p role={feedback.error ? "alert" : "status"}>
        {checking ? "Checking photograph…" : feedback.text}
      </p>
      {contest.assigned && (
        <section className="contest-section" aria-label="Assigned judging">
          <h2>Assigned judging</h2>
          {contest.judging?.length ? (
            <JudgeDeck contest={contest} entries={contest.judging} />
          ) : (
            <p>No entries are available for you to judge at this stage.</p>
          )}
        </section>
      )}
    </>
  );
}

function EntryActions({
  contest,
  entry,
  canChoose,
  onResume,
  onReplace,
}: {
  contest: Contest;
  entry: ContestEntry;
  canChoose: boolean;
  onResume: () => void;
  onReplace: () => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState({ text: "", error: false });
  async function change(action: string, extra: object = {}) {
    if (busy) return;
    setBusy(true);
    try {
      await contestAction(contest.id, action, { entry: entry.id, ...extra });
      setFeedback({ text: "Saved.", error: false });
      router.refresh();
    } catch (reason) {
      setFeedback({ text: contestError(reason), error: true });
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {contest.canEnter && (
        <div className="contest-section">
          {entry.pending ? (
            <button
              type="button"
              onClick={onResume}
              disabled={!canChoose || busy}
            >
              Recover pending upload
            </button>
          ) : (
            <button
              type="button"
              onClick={onReplace}
              disabled={!canChoose || busy}
            >
              Replace photograph
            </button>
          )}
          <form
            className="identity"
            onSubmit={(event) => {
              event.preventDefault();
              void change("entry_edit", {
                caption: new FormData(event.currentTarget).get("caption"),
              });
            }}
          >
            <label>
              Edit caption
              <input
                name="caption"
                maxLength={300}
                required
                defaultValue={entry.caption}
              />
            </label>
            <button disabled={busy}>Save caption</button>
          </form>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              if (window.confirm("Withdraw this submission?"))
                void change("withdraw");
            }}
          >
            Withdraw submission
          </button>
        </div>
      )}
      <button
        type="button"
        disabled={busy}
        onClick={() => void change("consent", { enabled: !entry.consent })}
      >
        {entry.consent
          ? "Withdraw gallery consent"
          : "Allow public gallery display"}
      </button>
      <p role={feedback.error ? "alert" : "status"}>{feedback.text}</p>
    </>
  );
}
