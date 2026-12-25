"use client";
import { useCallback, useState } from "react";
import type { ReactNode } from "react";
import type { Photo } from "@/server/photo-data";
export function PhotoDisplay({
  photo,
  alt,
  detail = false,
  eager = false,
  onStatusChange,
  renderFailure,
  failureStyle = "standard",
}: {
  photo: Photo;
  alt: string;
  detail?: boolean;
  eager?: boolean;
  onStatusChange?: (status: "loading" | "ready" | "failed") => void;
  renderFailure?: (retry: () => void) => ReactNode;
  failureStyle?: "standard" | "editorial";
}) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const updateState = useCallback((next: "loading" | "ready" | "failed") => {
    setState(next);
    onStatusChange?.(next);
  }, [onStatusChange]);
  // Decode observes cached completion without treating an in-flight image as failed.
  const observe = useCallback((image: HTMLImageElement | null) => {
    if (!image) return;
    const observedAttempt = image.parentElement?.dataset.attempt;
    void image
      .decode()
      .then(() => {
        if (
          image.isConnected &&
          image.parentElement?.dataset.attempt === observedAttempt
        )
          updateState("ready");
      })
      .catch(() => {
        if (
          image.isConnected &&
          image.complete &&
          !image.naturalWidth &&
          image.parentElement?.dataset.attempt === observedAttempt
        )
          updateState("failed");
      });
  }, [updateState]);
  const url = (variant: string) =>
    `/media/${photo.id}/${variant}` + (attempt ? `?retry=${attempt}` : "");
  function retry() {
    setAttempt((n) => n + 1);
    updateState("loading");
  }
  const sources = (
    [
      [400, "small"],
      [1000, "medium"],
    ] as const
  )
    .filter(([bound]) => bound < Math.max(photo.width, photo.height))
    .map(
      ([bound, variant]) =>
        [
          Math.max(
            1,
            Math.round(
              (bound * photo.width) / Math.max(photo.width, photo.height),
            ),
          ),
          variant,
        ] as const,
    )
    .filter(
      ([width], i, all) =>
        width < photo.width &&
        all.findIndex(([candidate]) => candidate === width) === i,
    )
    .map(([width, variant]) => url(variant) + " " + width + "w");
  sources.push(url("large") + " " + photo.width + "w");
  return (
    <div
      className="print photo-image"
      style={detail ? undefined : { aspectRatio: photo.width + "/" + photo.height }}
      data-attempt={attempt}
    >
      {state === "failed" ? (
        renderFailure ? renderFailure(retry) : (
          <div
            className={
              failureStyle === "editorial"
                ? "photo-image-failure photo-image-failure-editorial"
                : "photo-image-failure"
            }
            role="alert"
          >
            {failureStyle === "editorial" && <span>FRAME UNAVAILABLE</span>}
            <p>
              Could not load this photograph.
            </p>
            <button
              type="button"
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                retry();
              }}
            >
              Retry
            </button>
          </div>
        )
      ) : (
        <>
          {state === "loading" && (
            <span role="status">Loading photograph…</span>
          )}
          {/* The private proxy must receive the user's session on each request. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={attempt}
            ref={observe}
            width={photo.width}
            height={photo.height}
            src={url("large")}
            srcSet={sources.join(", ")}
            sizes={
              detail
                ? "(max-width: 700px) 89vw, 900px"
                : "(max-width: 650px) 89vw, (max-width: 940px) 44vw, 30vw"
            }
            loading={eager ? "eager" : "lazy"}
            fetchPriority={eager ? "high" : "auto"}
            alt={alt}
            onLoad={(event) => {
              if (
                event.currentTarget.parentElement?.dataset.attempt ===
                String(attempt)
              )
                updateState("ready");
            }}
            onError={(event) => {
              if (
                event.currentTarget.parentElement?.dataset.attempt ===
                String(attempt)
              )
                updateState("failed");
            }}
          />
        </>
      )}
    </div>
  );
}
