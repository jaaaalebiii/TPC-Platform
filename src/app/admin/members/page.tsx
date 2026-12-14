import { Preview } from "@/components/Preview";

const title = "Members";
export const metadata = { title: title + " · Committee admin" };
export default function Page() {
  return (
    <Preview area="admin" title={title}>
      <p className="prose">
        Membership and role management are unavailable. No directory is
        connected.
      </p>
    </Preview>
  );
}
