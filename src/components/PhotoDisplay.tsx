"use client";
import { useCallback, useState } from "react";
import type { Photo } from "@/server/photo-data";
export function PhotoDisplay({
  photo,
  alt,
  detail = false,
}: {
  photo: Photo;
  alt: string;
  detail?: boolean;
}) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  // A cached image or an early failure may finish before hydration attaches events.
  const observe = useCallback((image: HTMLImageElement | null) => {
    if (image?.complete)
      queueMicrotask(() => {
        if (image.isConnected)
          setState(image.naturalWidth ? "ready" : "failed");
      });
  }, []);
  const url = (variant: string) =>
    `/media/${photo.id}/${variant}` + (attempt ? `?retry=${attempt}` : "");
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
      style={{ aspectRatio: photo.width + "/" + photo.height }}
    >
      {state === "failed" ? (
        <div role="alert">
          Could not load this photograph.{" "}
          <button
            type="button"
            onClick={() => {
              setAttempt((n) => n + 1);
              setState("loading");
            }}
          >
            Retry
          </button>
        </div>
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
            loading="lazy"
            alt={alt}
            onLoad={() => setState("ready")}
            onError={() => setState("failed")}
          />
        </>
      )}
    </div>
  );
}
