"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { Photo } from "@/server/photo-data";
import { PhotoDisplay } from "@/components/PhotoDisplay";
import styles from "./photo-viewer.module.css";

export function PhotoViewer({
  photos,
  caption,
}: {
  photos: Photo[];
  caption: string;
}) {
  const router = useRouter();
  const [active, setActive] = useState(0);
  const count = photos.length;
  const current = photos[active];

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          target.closest("input, textarea, select, [contenteditable='true']"))
      )
        return;

      if (event.key === "Escape") {
        event.preventDefault();
        router.push("/explore");
      } else if (count > 1 && event.key === "ArrowLeft") {
        event.preventDefault();
        setActive((index) => (index + count - 1) % count);
      } else if (count > 1 && event.key === "ArrowRight") {
        event.preventDefault();
        setActive((index) => (index + 1) % count);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [count, router]);

  if (!current) return null;

  return (
    <section className={styles.viewer} aria-label="Photograph viewer">
      <div className={styles.viewerBar}>
        <p>TPC / PHOTOGRAPH</p>
        <button
          type="button"
          className={styles.close}
          onClick={() => router.push("/explore")}
          aria-label="Close photo viewer and return to Explore"
        >
          <span aria-hidden="true">×</span>
          Close
        </button>
      </div>
      <div className={styles.stage}>
        {active > 0 ? (
          <button
            type="button"
            className={`${styles.step} ${styles.previous}`}
            aria-label="Previous photograph"
            onClick={() => setActive((index) => (index + count - 1) % count)}
          >
            <span aria-hidden="true">←</span>
          </button>
        ) : (
          <span className={styles.stepPlaceholder} aria-hidden="true" />
        )}
        <div className={styles.imageFrame} key={current.id}>
          <PhotoDisplay
            photo={current}
            alt={caption + (count > 1 ? ` (photo ${active + 1})` : "")}
            detail
            eager
            renderFailure={(retry) => (
              <div className={styles.failure} role="alert">
                <p>This photograph could not be loaded.</p>
                <button type="button" onClick={retry}>
                  Retry photograph
                </button>
              </div>
            )}
          />
        </div>
        {active < count - 1 ? (
          <button
            type="button"
            className={`${styles.step} ${styles.next}`}
            aria-label="Next photograph"
            onClick={() => setActive((index) => (index + 1) % count)}
          >
            <span aria-hidden="true">→</span>
          </button>
        ) : (
          <span className={styles.stepPlaceholder} aria-hidden="true" />
        )}
      </div>
      {count > 1 && (
        <p className={styles.position} aria-live="polite">
          {String(active + 1).padStart(2, "0")} / {String(count).padStart(2, "0")}
          <span> · Use ← and → to move through this post</span>
        </p>
      )}
      {Object.keys(current.metadata).length > 0 && (
        <div className={styles.cameraMetadata} aria-label="Photograph metadata">
          {Object.entries(current.metadata).map(([tag, value]) => (
            <span key={tag}>
              {tag === "FNumber"
                ? `f/${value}`
                : tag === "ExposureTime"
                  ? `${Number(value.toPrecision(3))} s`
                  : tag === "FocalLength"
                    ? `${value} mm`
                    : `ISO ${value}`}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
