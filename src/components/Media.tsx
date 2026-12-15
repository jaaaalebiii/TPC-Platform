"use client";
import type { Photo } from "@/fixtures/demo";

export function Failure({ photo, retry }: { photo: Photo; retry: () => void }) {
  return (
    <div role="alert" className="failure">
      Could not load {photo.title}. <button onClick={retry}>Retry</button>
    </div>
  );
}
