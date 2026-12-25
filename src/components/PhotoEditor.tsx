"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { categories, scopes, isUuid, type UploadState } from "@/photography";
import { validateSelection } from "./photo-selection";
import type { Post } from "@/server/photo-data";
import { photoMutation, photoUploads } from "./photo-client";
import { sendImage } from "./send-image";
import styles from "./PhotoEditor.module.css";

const scopeText = {
  campus: "Campus only",
  public: "Public",
  private: "Private",
};
export function PhotoFields({
  post,
  disabled = false,
  prominent = false,
}: {
  post?: Pick<Post, "caption" | "category" | "visibility"> | undefined;
  disabled?: boolean;
  prominent?: boolean;
}) {
  return (
    <fieldset className="photo-fields" disabled={disabled}>
      <label>
        Caption
        <textarea
          name="caption"
          rows={4}
          maxLength={1200}
          required
          defaultValue={post?.caption}
        />
      </label>
      <label>
        Category
        <select name="category" defaultValue={post?.category ?? "other"}>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </label>
      {prominent ? <fieldset><legend>Who can see this post?</legend><div className="scope-choices">
        {scopes.map((s) => <label key={s}>
          <input type="radio" name="visibility" value={s} defaultChecked={(post?.visibility ?? "campus") === s} />
          <span><strong>{scopeText[s]}</strong><small>{s === "public" ? "Anyone" : s === "campus" ? "Verified members" : "Only you"}</small></span>
        </label>)}
      </div></fieldset> : <label>Visibility
        <select name="visibility" defaultValue={post?.visibility ?? "campus"}>
          {scopes.map((s) => <option key={s} value={s}>{scopeText[s]}</option>)}
        </select>
      </label>}
    </fieldset>
  );
}
type Selection = { file: File; hash: string; url: string };
type PendingUpload = UploadState | { operation: string; state: "pending" };
const notice = (reason: unknown) =>
  reason instanceof Error
    ? reason.message
    : "Could not reach the photography service.";
const uploadStatus = async (operation: string, signal?: AbortSignal) =>
  (await photoUploads(operation, signal))[0];

export function UploadPhotos({ account }: { account: string }) {
  const router = useRouter();
  const prefix = "tpc:photo-operation:" + account + ":";
  const [selection, setSelection] = useState<Selection[]>([]);
  const [outstanding, setOutstanding] = useState<PendingUpload[]>([]);
  const [active, setActive] = useState<PendingUpload | null>(null);
  const [initialized, setInitialized] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [progress, setProgress] = useState(0);
  const [cancelling, setCancelling] = useState(false);
  const [dragging, setDragging] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const controller = useRef<AbortController | null>(null);
  const selectedRef = useRef<Selection[]>([]);
  const mounted = useRef(true);
  const draft = active?.state === "draft" ? active : null;
  const needsFiles = !draft || draft.images.some((image) => !image.ready);
  const legacy = draft?.images.some((image) => !image.ready && !image.hash);

  useEffect(() => { selectedRef.current = selection; }, [selection]);
  useEffect(() => () => selectedRef.current.forEach(({ url }) => URL.revokeObjectURL(url)), []);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      controller.current?.abort();
    };
  }, []);
  useEffect(() => {
    const abort = new AbortController();
    async function load() {
      try {
        const drafts = await photoUploads(undefined, abort.signal);
        const merged = new Map<string, PendingUpload>(
          drafts.map((item) => [item.operation, item]),
        );
        const pending = Object.keys(localStorage)
          .filter((key) => key.startsWith(prefix))
          .map((key) => key.slice(prefix.length))
          .filter(isUuid);
        for (const operation of pending) {
          if (merged.has(operation)) continue;
          const state = await uploadStatus(operation, abort.signal);
          if (abort.signal.aborted) return;
          if (state?.state === "closed")
            localStorage.removeItem(prefix + operation);
          else merged.set(operation, state ?? { operation, state: "pending" });
        }
        if (abort.signal.aborted) return;
        setOutstanding([...merged.values()]);
        if (merged.size === 1) setActive([...merged.values()][0] ?? null);
        setInitialized(true);
      } catch (reason) {
        if (!abort.signal.aborted) {
          setError(true);
          setMessage(notice(reason));
        }
      }
    }
    void load();
    return () => abort.abort();
  }, [prefix, refresh]);

  function select(item: PendingUpload | null) {
    form.current?.reset();
    selection.forEach(({ url }) => URL.revokeObjectURL(url));
    setActive(item);
    setSelection([]);
    setMessage("");
    setError(false);
    setProgress(0);
  }

  async function choose(files: File[]) {
    selection.forEach(({ url }) => URL.revokeObjectURL(url));
    setSelection([]);
    setError(false);
    setMessage("");
    if (!files.length) return;
    setChecking(true);
    try {
      const expected = draft?.images.map((image) => image.hash ?? "");
      const valid = await validateSelection(files, expected);
      if (mounted.current)
        setSelection(
          valid.map((item) => ({
            ...item,
            url: URL.createObjectURL(item.file),
          })),
        );
    } catch (reason) {
      if (fileInput.current) fileInput.current.value = "";
      setMessage(notice(reason));
      setError(true);
    } finally {
      setChecking(false);
    }
  }

  function finish(state: UploadState) {
    if (!state.id) throw Error("Published post is unavailable.");
    localStorage.removeItem(prefix + state.operation);
    setActive({ ...state, state: "published" });
    router.push(`/photos/${state.id}`);
    router.refresh();
  }

  async function upload(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (controller.current || cancelling || checking || !initialized) return;
    const values = new FormData(event.currentTarget);
    const operation = active?.operation ?? crypto.randomUUID();
    const abort = new AbortController();
    controller.current = abort;
    setError(false);
    setBusy(true);
    setProgress(0);
    setMessage("Checking upload status…");
    try {
      // Only the operation key is persisted. The server owns draft details and hashes.
      localStorage.setItem(prefix + operation, "1");
      if (!active) setActive({ operation, state: "pending" });
      let state = await uploadStatus(operation, abort.signal);
      if (!state) {
        if (!selection.length)
          throw Error("Choose the original photographs to resume.");
        state = await photoMutation<UploadState>(
          {
            action: "reserve",
            operation,
            caption: values.get("caption"),
            category: values.get("category"),
            visibility: values.get("visibility"),
            sizes: selection.map(({ file }) => file.size),
            hashes: selection.map(({ hash }) => hash),
          },
          abort.signal,
        );
      }
      if (state.state === "published") {
        finish(state);
        return;
      }
      if (!state.id || state.state !== "draft")
        throw Error("This draft is closed. Start a new upload.");
      setActive(state);
      if (
        state.images.some((image) => !image.ready) &&
        (state.images.length !== selection.length ||
          state.images.some(
            (image, index) => image.hash !== selection[index]?.hash,
          ))
      )
        throw Error("Reselect the original photographs in the same order.");
      for (const [index, image] of state.images.entries()) {
        if (image.ready) continue;
        setMessage(
          `Uploading photograph ${index + 1} of ${state.images.length}…`,
        );
        const selected = selection[index];
        if (!selected) throw Error("Reselect the original photographs.");
        await sendImage(
          `/api/photography/upload/${state.id}/${image.id}`,
          selected.file,
          abort.signal,
          (pct) => {
            setProgress(
              Math.round(((index + pct / 100) * 95) / state.images.length),
            );
            if (pct === 100) setMessage(`Processing photograph ${index + 1}…`);
          },
        );
      }
      setMessage("Publishing…");
      await photoMutation({ id: state.id, action: "publish" }, abort.signal);
      setProgress(100);
      finish(state);
    } catch (reason) {
      if (!abort.signal.aborted) {
        setError(true);
        setMessage(notice(reason));
      }
    } finally {
      if (controller.current === abort) {
        controller.current = null;
        setBusy(false);
      }
    }
  }

  function forget(operation: string) {
    localStorage.removeItem(prefix + operation);
    setOutstanding((items) =>
      items.filter((item) => item.operation !== operation),
    );
  }

  async function cancel() {
    if (cancelling) return;
    setCancelling(true);
    controller.current?.abort();
    controller.current = null;
    setBusy(false);
    try {
      if (active) {
        const result = await photoMutation<UploadState>({
          action: "discard",
          operation: active.operation,
        });
        if (result.state === "published") {
          setActive(result);
          return;
        }
        forget(active.operation);
      }
      select(null);
      setMessage("Upload cancelled.");
    } catch {
      setError(true);
      setMessage("Upload stopped. Retry cancellation to discard the draft.");
    } finally {
      setCancelling(false);
    }
  }

  return (
    <div className={`identity photo-upload ${styles.workspace}`}>
      {!initialized && (
        <p role={error ? "alert" : "status"}>
          {message || "Checking for saved uploads…"}
        </p>
      )}
      {!initialized && error && (
        <button
          type="button"
          onClick={() => {
            setError(false);
            setMessage("");
            setRefresh((value) => value + 1);
          }}
        >
          Retry checking uploads
        </button>
      )}
      {initialized && outstanding.length > 0 && (
        <section aria-label="Saved uploads" className={styles.savedUploads}>
          <div>
            <span className={styles.eyebrow}>DARKROOM / IN PROGRESS</span>
            <h2>Saved uploads</h2>
          </div>
          <ul>
            {outstanding.map((item) => (
              <li key={item.operation}>
                <button
                  type="button"
                  disabled={busy || cancelling || checking}
                  onClick={() => select(item)}
                >
                  {item.state === "published"
                    ? "Open published upload"
                    : "Recover upload"}
                  {item.state !== "pending" && item.caption
                    ? `: ${item.caption}`
                    : ""}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {initialized && active?.state === "published" && (
        <div className={styles.publishedState}>
          <p role="status">This upload was already published.</p>
          <button className="cta" type="button" onClick={() => finish(active)}>
            View published post
          </button>
          <button
            type="button"
            onClick={() => {
              forget(active.operation);
              select(null);
            }}
          >
            Start a new upload
          </button>
        </div>
      )}
      {initialized && active?.state !== "published" && (
        <form
          className={`identity ${styles.form}`}
          ref={form}
          onSubmit={upload}
          aria-busy={busy || cancelling || checking}
        >
          <div className={styles.workspaceGrid}>
          <section className={styles.selectionSection} aria-labelledby="selection-title">
            <div className={styles.sectionHeading}>
              <div>
                <span className={styles.eyebrow}>01 / CONTACT SHEET</span>
                <h2 id="selection-title">Prepare your frames</h2>
              </div>
              {!!selection.length && <span className={styles.frameCount}>{String(selection.length).padStart(2, "0")} / 05</span>}
            </div>
            <p className={styles.guidance}>
              Up to five still JPEG, PNG or WebP photographs, each up to 20 MB. Files are checked before preview. GPS and other identifying metadata are stripped during processing.
            </p>
          {legacy && (
            <p className={styles.draftNotice}>Discard this older draft to upload the photographs again.</p>
          )}
          {draft && needsFiles && !legacy && (
            <p className={styles.draftNotice}>
              Reselect the original photographs in the same order to resume.
            </p>
          )}
          {draft && !needsFiles && (
            <p className={styles.draftNotice}>All photographs are ready. Continue to publish the post.</p>
          )}
          {needsFiles && !legacy && (
            <div className={styles.dropZone} data-testid="photo-drop-zone" data-dragging={dragging}
              onDragEnter={(event) => { event.preventDefault(); setDragging(true); }}
              onDragOver={(event) => event.preventDefault()}
              onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragging(false); }}
              onDrop={(event) => {
                event.preventDefault(); setDragging(false);
                if (!busy && !checking && !cancelling) void choose(Array.from(event.dataTransfer.files));
              }}>
              <span className={styles.dropMark} aria-hidden="true">＋</span>
              <p className={styles.dropTitle}>Add photographs to your contact sheet</p>
              <p className={styles.dropHint}>Drop files here, or browse your device</p>
              <label className={styles.browseButton}>
              Browse files
              <input className={styles.fileInput} ref={fileInput}
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp,.jpeg,.jpg,.png,.webp"
                required={!selection.length}
                disabled={busy || cancelling || checking}
                aria-label="Photographs"
                onChange={(event) => void choose(Array.from(event.currentTarget.files ?? []))}
              />
              </label>
              <small>Still images · maximum 5 files · 20 MB each</small>
            </div>
          )}
          {!!selection.length && (
            <div className={`photo-previews ${styles.contactSheet}`} aria-label={`${selection.length} selected photographs`}>
              {selection.map(({ url, file }) => (
                <PreviewItem key={url} url={url} name={file.name} onRemove={() => {
                  if (draft) {
                    selection.forEach((item) => URL.revokeObjectURL(item.url));
                    setSelection([]);
                    setMessage("Reselect every original photograph to resume this draft.");
                  } else {
                    URL.revokeObjectURL(url);
                    setSelection((items) => items.filter((item) => item.url !== url));
                  }
                  if (fileInput.current) fileInput.current.value = "";
                }} />
              ))}
            </div>
          )}
          </section>
          <section className={styles.settingsSection} aria-labelledby="details-title">
            <div className={styles.sectionHeading}>
              <div>
                <span className={styles.eyebrow}>02 / PRINT NOTES</span>
                <h2 id="details-title">Details & audience</h2>
              </div>
            </div>
          <PhotoFields
            key={draft?.operation ?? "new"}
            post={
              draft?.caption && draft.category && draft.visibility
                ? {
                    caption: draft.caption,
                    category: draft.category,
                    visibility: draft.visibility,
                  }
                : undefined
            }
            disabled={!!draft || busy || checking || cancelling}
            prominent
          />
          </section>
          <section className={styles.publishSection} aria-label="Upload status and actions">
            <span className={styles.eyebrow}>03 / DEVELOP & SHARE</span>
          {(busy || progress > 0) && (
            <div className={styles.progressBlock}>
              <div className={styles.progressLabel}><span>{message || "Preparing upload"}</span><span>{progress}%</span></div>
              <progress aria-label="Upload progress" value={progress} max={100} />
            </div>
          )}
          <div className={styles.actions}>
            <button
              className={`cta ${styles.publishButton}`}
              disabled={busy || cancelling || checking || !!legacy}
            >
              {busy
                ? "Uploading…"
                : active
                  ? "Retry upload"
                  : "Publish photographs"}
            </button>
            {(active || selection.length > 0) && (
              <button
                type="button"
                disabled={cancelling || checking}
                onClick={() => void cancel()}
              >
                Cancel upload
              </button>
            )}
          </div>
          <p className={styles.feedback} role={error ? "alert" : "status"}>
            {checking ? "Checking photographs…" : message}
          </p>
          </section>
          </div>
        </form>
      )}
    </div>
  );
}

function PreviewItem({ url, name, onRemove }: { url: string; name: string; onRemove: () => void }) {
  // The browser owns this temporary blob URL. The upload sends the original file.
  return (
    <figure className={styles.previewItem}>
      <Image
        src={url}
        width={240}
        height={180}
        unoptimized
        alt={`Preview of ${name}`}
      />
      <figcaption><span className={styles.previewIndex}>FRAME</span><span title={name}>{name}</span></figcaption>
      <button className={styles.removeButton} type="button" onClick={onRemove} aria-label={`Remove frame: ${name}`}>Remove frame</button>
    </figure>
  );
}
export function PhotoControls({
  post,
  detail = false,
  discussionOnly = false,
  ownerOnly = false,
}: {
  post: Post;
  detail?: boolean;
  discussionOnly?: boolean;
  ownerOnly?: boolean;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function mutate(action: string, extras: object = {}) {
    setPending(true);
    setError("");
    try {
      await photoMutation({ id: post.id, action, ...extras });
      if (action === "delete") router.replace("/student");
      router.refresh();
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save.");
      return false;
    } finally {
      setPending(false);
    }
  }
  return (
    <>
      {!discussionOnly && !ownerOnly && <div className="photo-controls">
        <button
          type="button"
          disabled={pending}
          aria-pressed={post.liked}
          onClick={() => mutate("like", { enabled: !post.liked })}
        >
          {post.liked ? "Unlike" : "Like"}
        </button>
        <button
          type="button"
          disabled={pending}
          aria-pressed={post.saved}
          onClick={() => mutate("bookmark", { enabled: !post.saved })}
        >
          {post.saved ? "Remove bookmark" : "Bookmark"}
        </button>
      </div>}
      {detail && !ownerOnly && (
        <form
          className="identity"
          onSubmit={async (event) => {
            event.preventDefault();
            const target = event.currentTarget;
            if (
              await mutate("comment", {
                text: new FormData(target).get("text"),
              })
            )
              target.reset();
          }}
        >
          <label>
            Add a comment
            <textarea name="text" required maxLength={600} />
          </label>
          <button className="cta" disabled={pending}>
            Post comment
          </button>
        </form>
      )}
      {detail && post.owner && !discussionOnly && (
        <details>
          <summary>Edit or delete post</summary>
          <form
            className="identity"
            onSubmit={(event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              void mutate("edit", {
                caption: data.get("caption"),
                category: data.get("category"),
                visibility: data.get("visibility"),
              });
            }}
          >
            <PhotoFields post={post} />
            <button className="cta" disabled={pending}>
              Save changes
            </button>
          </form>
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              if (confirm("Delete this post and its photographs?"))
                void mutate("delete");
            }}
          >
            Delete post
          </button>
        </details>
      )}
      {error && (
        <p className="photo-error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
