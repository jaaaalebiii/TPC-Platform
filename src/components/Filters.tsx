"use client";
import { useSearchParams } from "next/navigation";
import { photos, byCategory } from "@/fixtures/demo";
const categories = ["All", ...new Set(photos.map((p) => p.category))];
export function Filters({
  frames,
}: {
  frames: Record<string, React.ReactNode>;
}) {
  const value = useSearchParams().get("category");
  const filter = value && categories.includes(value) ? value : "All";
  function select(category: string) {
    const url = new URL(window.location.href);
    if (category === "All") url.searchParams.delete("category");
    else url.searchParams.set("category", category);
    window.history.replaceState(null, "", url);
  }
  return (
    <>
      <div className="filters" role="group" aria-label="Filter photos">
        {categories.map((category) => (
          <button
            key={category}
            aria-pressed={category === filter}
            onClick={() => select(category)}
          >
            {category}
          </button>
        ))}
      </div>
      <div className="prints" aria-live="polite">
        {byCategory(filter).map((photo) => frames[photo.slug])}
      </div>
    </>
  );
}
