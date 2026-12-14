import { Preview } from "@/components/Preview";

const title = "Contests & judging";
export const metadata = { title: title + " · Committee admin" };
export default function Page() {
  return (
    <Preview area="admin" title={title}>
      <p className="prose">
        Contest setup and assigned judging are unavailable. No submissions are
        connected.
      </p>
    </Preview>
  );
}
