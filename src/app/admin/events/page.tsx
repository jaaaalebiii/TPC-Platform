import { Preview } from "@/components/Preview";

const title = "Events";
export const metadata = { title: title + " · Committee admin" };
export default function Page() {
  return (
    <Preview area="admin" title={title}>
      <p className="prose">
        Event setup and registration management are unavailable.
      </p>
    </Preview>
  );
}
