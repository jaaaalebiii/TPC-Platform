"use client";
import Image from "next/image";
import { useState } from "react";
import type { Photo } from "@/fixtures/demo";

export function Failure({ photo, retry }: { photo: Photo; retry: () => void }) {
  return (
    <div role="alert" className="failure">
      Could not load {photo.title}. <button onClick={retry}>Retry</button>
    </div>
  );
}
export function Print({ photo }: { photo: Photo }) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  return (
    <div
      className="print"
      style={{ aspectRatio: photo.width + "/" + photo.height }}
    >
      {state === "failed" ? (
        <Failure
          photo={photo}
          retry={() => {
            setAttempt((a) => a + 1);
            setState("loading");
          }}
        />
      ) : (
        <>
          {state === "loading" && (
            <span role="status">Loading photograph…</span>
          )}
          <Image
            key={attempt}
            // Retry the bounded public fixture directly if the optimizer failed.
            unoptimized={attempt > 0}
            src={
              "/demo/" +
              photo.slug +
              ".webp" +
              (attempt ? "?retry=" + attempt : "")
            }
            sizes="(max-width: 650px) 89vw, (max-width: 940px) 44vw, 30vw"
            width={photo.width}
            height={photo.height}
            alt={photo.alt}
            onLoad={() => setState("ready")}
            onError={() => setState("failed")}
          />
        </>
      )}
    </div>
  );
}
