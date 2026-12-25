"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./MemberProfile.module.css";

const phrase = "Your story starts here.";

type ReferencePhoto = {
  id: string;
  alt: string;
  width: number;
  height: number;
};

export function ProfileOnboardingViewfinder({
  reference,
}: {
  reference?: ReferencePhoto | undefined;
}) {
  const frame = useRef<HTMLElement | null>(null);
  const image = useRef<HTMLImageElement | null>(null);
  const started = useRef(false);
  const [observed, setObserved] = useState(false);
  const [visible, setVisible] = useState(false);
  const [typing, setTyping] = useState(false);
  const [failed, setFailed] = useState(false);
  const [imageReady, setImageReady] = useState(false);
  const [typedPhrase, setTypedPhrase] = useState(phrase);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;
    let timer: number | undefined;
    const imageCheck = window.setTimeout(() => {
      if (image.current?.complete && image.current.naturalWidth > 0) {
        setImageReady(true);
      }
    }, 0);
    const start = () => {
      if (started.current) return;
      started.current = true;
      setTypedPhrase("");
      setVisible(true);
      setTyping(true);
      let count = 0;
      timer = window.setInterval(() => {
        count += 1;
        setTypedPhrase(phrase.slice(0, count));
        if (count >= phrase.length) {
          if (timer !== undefined) window.clearInterval(timer);
          setTyping(false);
        }
      }, 115);
    };

    const element = frame.current;
    if (!element || !("IntersectionObserver" in window)) {
      timer = window.setTimeout(start, 0);
      return () => {
        window.clearTimeout(imageCheck);
        if (timer !== undefined) window.clearInterval(timer);
      };
    }

    const observer = new IntersectionObserver(
      (entries) => {
        setObserved(true);
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect();
          start();
        }
      },
      { threshold: 0.15 },
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
      window.clearTimeout(imageCheck);
      if (timer !== undefined) window.clearInterval(timer);
    };
  }, []);

  const showPhoto = reference && !failed;

  return (
    <figure
      ref={frame}
      className={styles.onboardingViewfinder}
      data-onboarding-viewfinder
      data-observed={observed}
      data-visible={visible}
      data-typing={typing}
      data-image-ready={imageReady}
    >
      {showPhoto ? (
        // The opt-in photograph is served only by the existing loopback-gated route.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          ref={image}
          className={styles.onboardingPhoto}
          data-camera-image
          src={`/api/local-design-reference/${reference.id}`}
          alt={reference.alt}
          width={reference.width}
          height={reference.height}
          loading="lazy"
          decoding="async"
          onLoad={() => setImageReady(true)}
          onError={() => setFailed(true)}
        />
      ) : (
        <div className={styles.onboardingFallback} aria-hidden="true">
          <span className={styles.fallbackLabel}>TPC / OPEN FRAME</span>
          <span className={styles.fallbackCrosshair} />
          <span className={styles.fallbackNote}>A place for the frame you choose.</span>
        </div>
      )}
      <div className={styles.viewfinderOverlay} aria-hidden="true">
        <span className={styles.frameNumber}>FRAME 001</span>
        <span className={styles.focusCorners} />
        <span className={styles.exposureMark}>● &nbsp; READY</span>
      </div>
      <figcaption className={styles.onboardingCaption}>
        {showPhoto && (
          <span className={styles.referenceNotice}>
            Local design reference / not approved for public use
          </span>
        )}
        <span className={styles.typewriter}>
          <span className={styles.srOnly}>{phrase}</span>
          <span className={styles.typedPhrase} aria-hidden="true">
            {typedPhrase}
          </span>
        </span>
        <span className={styles.captionCredit}>
          THE PHOTOGRAPHY CLUB / SIT PUNE
        </span>
      </figcaption>
    </figure>
  );
}
