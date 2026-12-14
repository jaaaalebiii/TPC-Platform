import { Preview } from "@/components/Preview";
import { Programme } from "@/components/Programme";
const title = "Events";
export const metadata = { title: title + " · Public site" };
export default function Page() {
  return (
    <Preview area="public" title={title}>
      <Programme type="event" />
    </Preview>
  );
}
