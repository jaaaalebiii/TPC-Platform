"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Photo } from "@/server/photo-data";
import { PhotoDisplay } from "@/components/PhotoDisplay";
import { photoOriginKey } from "@/components/PhotoNavigationLink";
import styles from "./photo-viewer.module.css";

export function PhotoViewer({
  photos,
  caption,
  postId,
}: {
  photos: Photo[];
  caption: string;
  postId: string;
}) {
  const router = useRouter();
  const [active, setActive] = useState(0);
  const originCleanup = useRef<ReturnType<typeof setTimeout> | null>(null);
  const count = photos.length;
  const current = photos[active];

  const returnToPhotographs = useCallback(() => {
    try {
      const value = sessionStorage.getItem(photoOriginKey(postId));
      if (value) {
        const parsed: unknown = JSON.parse(value);
        if (parsed && typeof parsed === "object") {
          const origin = parsed as { href?: unknown; createdAt?: unknown };
          if (
            typeof origin.href === "string" &&
            typeof origin.createdAt === "number" &&
            Date.now() - origin.createdAt <= 5 * 60_000
          ) {
            const url = new URL(origin.href, location.origin);
            if (
              url.origin === location.origin &&
              ["/explore", "/student"].includes(url.pathname)
            ) {
              sessionStorage.removeItem(photoOriginKey(postId));
              router.back();
              return;
            }
          }
        }
        sessionStorage.removeItem(photoOriginKey(postId));
      }
    } catch {
      // Private browsing can disable sessionStorage; direct links still work.
    }
    router.push("/explore");
  }, [postId, router]);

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
        returnToPhotographs();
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
  }, [count, returnToPhotographs]);

  useEffect(() => {
    if (originCleanup.current !== null) clearTimeout(originCleanup.current);
    return () => {
      originCleanup.current = setTimeout(() => {
        try {
          sessionStorage.removeItem(photoOriginKey(postId));
        } catch {
          // Storage can be unavailable; gallery navigation remains unaffected.
        }
      }, 0);
    };
  }, [postId]);

  if (!current) return null;

  return (
    <section className={styles.viewer} aria-label="Photograph viewer">
      <div className={styles.viewerBar}>
        <button
          type="button"
          className={styles.back}
          onClick={returnToPhotographs}
          aria-label="Back to photographs"
        >
          <span aria-hidden="true">←</span> Back to photographs
        </button>
      </div>
      <div
        className={styles.stage}
        data-orientation={
          current.width === current.height
            ? "square"
            : current.height > current.width
              ? "portrait"
              : "landscape"
        }
      >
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
        {count > 1 && (
          <nav className={styles.photoNavigation} aria-label="Post photographs">
            {active > 0 ? (
              <button
                type="button"
                className={styles.step}
                aria-label="Previous photograph"
                onClick={() => setActive((index) => (index + count - 1) % count)}
              >
                Previous
              </button>
            ) : (
              <span aria-hidden="true" />
            )}
            {active < count - 1 ? (
              <button
                type="button"
                className={styles.step}
                aria-label="Next photograph"
                onClick={() => setActive((index) => (index + 1) % count)}
              >
                Next
              </button>
            ) : (
              <span aria-hidden="true" />
            )}
          </nav>
        )}
      </div>
    </section>
  );
}
