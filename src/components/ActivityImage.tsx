"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./ActivityPages.module.css";

export function ActivityImage({
  src,
  alt,
  fit = "contain",
  eager = false,
  className,
}: {
  src: string;
  alt: string;
  fit?: "contain" | "cover";
  eager?: boolean;
  className?: string | undefined;
}) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const imageRef = useRef<HTMLImageElement>(null);
  useEffect(() => {
    // A cached/fast response can finish before hydration attaches React's image
    // handlers. Reconcile that already-completed request once the client mounts.
    const image = imageRef.current;
    if (image?.complete) setState(image.naturalWidth > 0 ? "ready" : "failed");
  }, [attempt]);
  return (
    <div
      className={`${styles.activityImage} ${className ?? ""}`}
      data-image-state={state}
      data-fit={fit}
      aria-busy={state === "loading"}
    >
      {state === "failed" ? (
        <div className={styles.imageFallback} role="status">
          <span>PHOTOGRAPH UNAVAILABLE</span>
          <p>This photograph cannot be displayed right now.</p>
          <button type="button" onClick={() => { setState("loading"); setAttempt((value) => value + 1); }}>
            Retry photograph
          </button>
        </div>
      ) : (
        // This URL remains the existing authorized media route; it is not optimized or cached here.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          ref={imageRef}
          src={`${src}${attempt ? `${src.includes("?") ? "&" : "?"}retry=${attempt}` : ""}`}
          alt={alt}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          onLoad={() => setState("ready")}
          onError={() => setState("failed")}
        />
      )}
      {state === "loading" && <span className={styles.imageLoading} aria-live="polite" aria-atomic="true">Loading photograph…</span>}
    </div>
  );
}
