import { ActivityImage } from "./ActivityImage";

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
  // Preserve the existing purpose-scoped, authorized private media route.
  return <ActivityImage src={`/contest-media/${purpose}/${id}`} alt={alt} eager={eager} />;
}
