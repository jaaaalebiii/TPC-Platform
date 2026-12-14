import { Preview } from "@/components/Preview";
import { Gallery } from "@/components/Gallery";
const title = "Explore";
export const metadata = { title: title + " · Public site" };
export default function Page() {
  return (
    <Preview area="public" title={title}>
      <Gallery />
    </Preview>
  );
}
