import { Suspense } from "react";
import { photos } from "@/fixtures/demo";
import { Print } from "./Media";
import { Filters } from "./Filters";

function frame(photo: (typeof photos)[number]) {
  return (
    <figure key={photo.slug}>
      <Print photo={photo} />
      <figcaption>
        <strong>{photo.title}</strong>
        <small>
          {photo.credit} · {photo.category}
        </small>
      </figcaption>
    </figure>
  );
}
export function Featured() {
  return <div className="prints">{photos.slice(1).map(frame)}</div>;
}
export function Gallery() {
  const frames = Object.fromEntries(
    photos.map((photo) => [photo.slug, frame(photo)]),
  );
  return (
    <Suspense fallback={<div className="prints">{Object.values(frames)}</div>}>
      <Filters frames={frames} />
    </Suspense>
  );
}
