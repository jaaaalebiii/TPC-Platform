import { Preview } from "@/components/Preview";

const title = "Features";
export const metadata = { title: title + " · Committee admin" };
export default function Page() {
  return (
    <Preview area="admin" title={title}>
      <p className="prose">
        Featuring photographs is unavailable in this preview.
      </p>
    </Preview>
  );
}
