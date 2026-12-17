export function ContestImage({
  purpose,
  id,
  alt,
  eager = false,
}: {
  purpose: "mine" | "judge" | "gallery" | "tie";
  id: string;
  alt: string;
  eager?: boolean;
}) {
  // The private proxy must authenticate the request and set no-store.
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className="contest-image"
      src={`/contest-media/${purpose}/${id}`}
      loading={eager ? "eager" : "lazy"}
      alt={alt}
    />
  );
}
