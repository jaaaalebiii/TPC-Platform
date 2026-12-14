"use client";
import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ArrowRight, ArrowUpRight } from "lucide-react";
import { photos, type Photo } from "@/fixtures/demo";
import { Failure } from "./Media";

type Slide = { photo: Photo; id: number; attempt: number };
type State = { request: Slide; visible: Slide | null; failed: boolean };
function move(state: State, step: number): State {
  const index =
    (photos.indexOf(state.request.photo) + step + photos.length) %
    photos.length;
  const photo = photos[index] ?? photos[0];
  const request =
    state.visible?.photo === photo
      ? state.visible
      : {
          photo,
          id: state.request.id + 1,
          attempt: step === 0 ? state.request.attempt + 1 : 0,
        };
  return { ...state, request, failed: false };
}

export function Hero() {
  const [{ request, visible, failed }, set] = useState<State>({
    request: { photo: photos[0], id: 0, attempt: 0 },
    visible: null,
    failed: false,
  });
  const pending = request !== visible;
  // Keep the same decoded DOM node when promoting a slide. Ignore detached requests.
  function finish(success: boolean) {
    set((state) =>
      state.request !== request
        ? state
        : {
            ...state,
            visible: success ? request : state.visible,
            failed: !success,
          },
    );
  }
  return (
    <section className="hero" aria-label="Featured slideshow">
      {[visible, pending && !failed ? request : null].map(
        (slide) =>
          slide && (
            <Image
              key={slide.id}
              src={
                "/demo/" +
                slide.photo.slug +
                ".webp" +
                (slide.attempt ? "?retry=" + slide.attempt : "")
              }
              width={slide.photo.width}
              height={slide.photo.height}
              alt={slide.photo.alt}
              loading="eager"
              unoptimized
              hidden={slide !== visible}
              onLoad={() => {
                if (slide !== visible) finish(true);
              }}
              onError={() => {
                if (slide !== visible) finish(false);
              }}
            />
          ),
      )}
      <div className="wrap relative">
        <div className="heroCopy">
          <p className="tag">Symbiosis Institute of Technology, Pune</p>
          <h1>
            The <em>Photography</em>
            <br />
            Club<span>.</span>
          </h1>
          <Link className="cta" href="/explore">
            Explore gallery <ArrowUpRight size={19} />
          </Link>
        </div>
        {failed ? (
          <Failure
            photo={request.photo}
            retry={() => set((state) => move(state, 0))}
          />
        ) : (
          pending && (
            <p role="status" className="loading">
              Loading photograph…
            </p>
          )
        )}
        <div className="controls">
          <div className="flex gap-2">
            <button
              aria-label="Previous photograph"
              onClick={() => set((state) => move(state, -1))}
            >
              <ArrowLeft />
            </button>
            <button
              aria-label="Next photograph"
              onClick={() => set((state) => move(state, 1))}
            >
              <ArrowRight />
            </button>
          </div>
          {visible && (
            <span className="count">
              0{photos.indexOf(visible.photo) + 1}{" "}
              <span>/ 0{photos.length}</span>
            </span>
          )}
          <div aria-live="polite" aria-atomic="true">
            {visible && (
              <>
                <strong>{visible.photo.title}</strong>
                <small>{visible.photo.credit} · Synthetic</small>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
