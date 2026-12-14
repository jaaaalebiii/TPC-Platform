import { Preview } from "@/components/Preview";

const title = "Moderation";
export const metadata = { title: title + " · Committee admin" };
export default function Page() {
  return (
    <Preview area="admin" title={title}>
      <p className="prose">
        Report review is unavailable. No reports or private content are
        connected.
      </p>
    </Preview>
  );
}
