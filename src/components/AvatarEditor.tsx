"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { avatarCrop, avatarLimit } from "@/avatar";
import { validateSelection } from "./photo-selection";
import { sendImage } from "./send-image";
import { Avatar } from "./Avatar";
import styles from "./MemberProfile.module.css";

type Picked = { file: File; hash: string; url: string; width: number; height: number };

export function AvatarEditor({ username, name }: { username: string; name: string }) {
  const router = useRouter();
  const [picked, setPicked] = useState<Picked | null>(null);
  const [x, setX] = useState(0.5);
  const [y, setY] = useState(0.5);
  const [zoom, setZoom] = useState(1);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  const [avatarPresent, setAvatarPresent] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const input = useRef<HTMLInputElement>(null);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => {
    if (picked) URL.revokeObjectURL(picked.url);
  }, [picked]);
  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    if (picked && !dialog.current?.open) dialog.current?.showModal();
  }, [picked]);
  function close() {
    if (busy) return;
    dialog.current?.close();
    pointers.current.clear();
    setPicked(null);
    if (input.current) input.current.value = "";
  }
  const bounded = (value: number) => Math.max(0, Math.min(1, value));
  const boundedZoom = (value: number) => Math.max(1, Math.min(3, value));
  function shift(dx: number, dy: number) {
    if (!picked || !canvas.current) return;
    const crop = avatarCrop(picked.width, picked.height, x, y, zoom);
    const width = canvas.current.getBoundingClientRect().width || 256;
    setX((value) => bounded(value - dx * crop.width / width / picked.width));
    setY((value) => bounded(value - dy * crop.height / width / picked.height));
  }
  function pointerMove(event: React.PointerEvent<HTMLCanvasElement>) {
    const old = pointers.current.get(event.pointerId);
    if (!old) return;
    const before = [...pointers.current.values()];
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const after = [...pointers.current.values()];
    if (before.length === 2) {
      const distance = (items: typeof before) => Math.hypot(items[0]!.x - items[1]!.x, items[0]!.y - items[1]!.y);
      const initial = distance(before);
      if (initial > 0) setZoom((value) => boundedZoom(value * distance(after) / initial));
      shift((after[0]!.x + after[1]!.x - before[0]!.x - before[1]!.x) / 2,
        (after[0]!.y + after[1]!.y - before[0]!.y - before[1]!.y) / 2);
    } else shift(event.clientX - old.x, event.clientY - old.y);
  }
  useEffect(() => {
    if (!picked || !canvas.current) return;
    const image = new Image();
    image.onload = () => {
      const context = canvas.current?.getContext("2d");
      if (!context) return;
      const crop = avatarCrop(picked.width, picked.height, x, y, zoom);
      context.clearRect(0, 0, 256, 256);
      context.drawImage(image, crop.left, crop.top, crop.width, crop.height, 0, 0, 256, 256);
    };
    image.src = picked.url;
    return () => { image.onload = null; };
  }, [picked, x, y, zoom]);
  async function select(file?: File) {
    setError(false); setMessage(""); setPicked(null);
    if (!file) return;
    if (file.size > avatarLimit) {
      setError(true); setMessage("Choose a JPEG, PNG or WebP up to 5 MB.");
      if (input.current) input.current.value = "";
      return;
    }
    setBusy(true);
    try {
      const [valid] = await validateSelection([file]);
      if (!valid) throw Error("Choose a readable photograph.");
      const bitmap = await createImageBitmap(file);
      const width = bitmap.width, height = bitmap.height;
      bitmap.close();
      setPicked({ ...valid, url: URL.createObjectURL(file), width, height });
      setX(0.5); setY(0.5); setZoom(1);
    } catch (cause) {
      setError(true);
      setMessage(cause instanceof Error ? cause.message : "This picture could not be previewed.");
      if (input.current) input.current.value = "";
    } finally { setBusy(false); }
  }
  async function upload() {
    if (!picked || busy) return;
    const controller = new AbortController();
    abort.current = controller;
    setBusy(true); setUploading(true); setError(false); setProgress(0); setMessage("Uploading profile picture…");
    try {
      await sendImage("/api/avatar", picked.file, controller.signal, (value) => {
        setProgress(value);
        if (value === 100) setMessage("Processing profile picture…");
      }, {
        "X-Image-Size": String(picked.file.size),
        "X-Image-SHA256": picked.hash,
        "X-Crop-X": String(x), "X-Crop-Y": String(y), "X-Crop-Zoom": String(zoom),
      });
      setMessage("Profile picture saved.");
      setAvatarPresent(true);
      setPicked(null); if (input.current) input.current.value = "";
      dialog.current?.close();
      window.dispatchEvent(new Event("tpc:avatar-updated"));
      router.refresh();
    } catch (cause) {
      if (controller.signal.aborted) setMessage("Upload cancelled. Your previous picture remains.");
      else {
        setError(true);
        setMessage(cause instanceof Error ? cause.message : "Upload failed. Try again.");
      }
    } finally { abort.current = null; setBusy(false); setUploading(false); }
  }
  async function remove() {
    if (busy) return;
    setBusy(true); setError(false); setMessage("Removing profile picture…");
    try {
      const response = await fetch("/api/avatar", { method: "DELETE", cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw Error(result.message ?? "Could not remove picture.");
      setMessage("Profile picture removed.");
      setAvatarPresent(false);
      setPicked(null); window.dispatchEvent(new Event("tpc:avatar-updated")); router.refresh();
    } catch (cause) {
      setError(true);
      setMessage(cause instanceof Error ? cause.message : "Could not remove picture.");
    } finally { setBusy(false); }
  }
  return (
    <section className={`avatar-editor ${styles.avatarEditor}`} aria-label="Profile picture">
      <div className={styles.avatarEditorHeading}>
        <h2>Profile photograph</h2>
        <p>JPEG, PNG or WebP · Up to 5 MB. Location and other metadata are removed.</p>
      </div>
      <div className={`avatar-edit-layout ${styles.avatarEditLayout}`}>
        <div className={styles.avatarPreviewFrame}>
          <Avatar username={username} name={name} size="medium" onPresenceChange={setAvatarPresent} />
        </div>
        <div className={styles.avatarActions}>
          <label className={styles.filePicker}>
            <span>{busy ? "Preparing photo…" : avatarPresent ? "Change photo" : "Upload photo"}</span>
            <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
              disabled={busy} onChange={(event) => void select(event.currentTarget.files?.[0])} />
          </label>
          {avatarPresent && <button type="button" disabled={busy} onClick={() => void remove()}>Remove photo</button>}
          <p className={styles.avatarSelection} aria-live="polite">
            {picked ? `Selected: ${picked.file.name}` : "Choose a photograph to preview and crop before saving."}
          </p>
        </div>
      </div>
      <dialog ref={dialog} className="avatar-dialog" aria-label="Crop profile picture"
        onCancel={(event) => { event.preventDefault(); close(); }}>
        {picked && <div className="avatar-crop">
          <h3>Crop profile picture</h3>
          <p className={styles.cropFilename}>Previewing {picked.file.name}</p>
          <p>Drag to reposition. Pinch or scroll to zoom. Arrow keys move the photograph; plus and minus change zoom.</p>
          <canvas ref={canvas} width={256} height={256} aria-label="Circular crop preview" role="img" tabIndex={0}
            onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY }); }}
            onPointerMove={pointerMove}
            onPointerUp={(event) => pointers.current.delete(event.pointerId)}
            onPointerCancel={(event) => pointers.current.delete(event.pointerId)}
            onWheel={(event) => { event.preventDefault(); setZoom((value) => boundedZoom(value - event.deltaY * 0.002)); }}
            onKeyDown={(event) => {
              const delta = { ArrowLeft: [8, 0], ArrowRight: [-8, 0], ArrowUp: [0, 8], ArrowDown: [0, -8] }[event.key as "ArrowLeft"];
              if (delta) { event.preventDefault(); shift(delta[0]!, delta[1]!); }
              if (["+", "=", "-"].includes(event.key)) { event.preventDefault(); setZoom((value) => boundedZoom(value + (event.key === "-" ? -0.05 : 0.05))); }
            }} />
          <label>Zoom <input type="range" min="1" max="3" step="0.05" value={zoom} onChange={(event) => setZoom(Number(event.target.value))} /></label>
          {uploading && <progress aria-label="Profile picture progress" value={progress} max={100} />}
          <div className="button-row">
            <button className="cta" type="button" disabled={busy} onClick={() => void upload()}>Save picture</button>
            <button type="button" disabled={busy} onClick={close}>Cancel</button>
            {uploading && <button type="button" onClick={() => abort.current?.abort()}>Cancel upload</button>}
          </div>
        </div>}
      </dialog>
      <p role={error ? "alert" : "status"}>{message}</p>
    </section>
  );
}
