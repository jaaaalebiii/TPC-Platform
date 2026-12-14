import { Preview } from "@/components/Preview";

const title = "Announcements";
export const metadata = { title: title + " · Committee admin" };
export default function Page() {
  return (
    <Preview area="admin" title={title}>
      <p className="prose">
        Publishing announcements is unavailable in this preview.
      </p>
    </Preview>
  );
}
