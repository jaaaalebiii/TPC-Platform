import { Preview } from "@/components/Preview";
import { Gallery } from "@/components/Gallery";
const title = "Discover";
export const metadata = { title: title + " · Student community" };
export default function Page() {
  return (
    <Preview area="student" title={title}>
      <Gallery />
    </Preview>
  );
}
