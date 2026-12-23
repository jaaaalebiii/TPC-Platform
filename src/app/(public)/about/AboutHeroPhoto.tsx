"use client";

import { useState } from "react";
import Link from "next/link";
import { Aperture, ArrowUpRight } from "lucide-react";
import { PhotoDisplay } from "@/components/PhotoDisplay";
import type { Photo } from "@/server/photo-data";
import styles from "./about.module.css";

export function AboutHeroPhoto({
  photo,
  postId,
  caption,
}: {
  photo: Photo;
  postId: string;
  caption: string;
}) {
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");

  return (
    <div className={styles.heroPhotograph} data-testid="about-hero-photo">
      <div className={styles.heroImage}>
        <PhotoDisplay
          photo={photo}
          alt={caption}
          eager
          onStatusChange={setStatus}
          renderFailure={(retry) => (
            <div className={styles.unavailableFrame} role="alert">
              <span className={styles.unavailableIndex}>TPC / FRAME UNAVAILABLE</span>
              <Aperture className={styles.unavailableAperture} aria-hidden="true" />
              <p>This photograph is not available on this visit.</p>
              <button type="button" onClick={retry}>Try again</button>
            </div>
          )}
        />
      </div>
      {status === "ready" && (
        <div className={styles.heroCredit} data-testid="about-hero-credit">
          <span>On view / public gallery</span>
          <Link href={`/photos/${postId}`}>
            {caption} <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        </div>
      )}
    </div>
  );
}
