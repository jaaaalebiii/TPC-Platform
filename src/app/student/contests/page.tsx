import { Preview } from "@/components/Preview";
import { Programme } from "@/components/Programme";
const title = "Contests";
export const metadata = { title: title + " · Student community" };
export default function Page() {
  return (
    <Preview area="student" title={title}>
      <Programme type="contest" />
    </Preview>
  );
}
