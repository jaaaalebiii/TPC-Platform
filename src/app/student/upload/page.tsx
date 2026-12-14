import { Preview } from "@/components/Preview";

const title = "Upload";
export const metadata = { title: title + " · Student community" };
export default function Page() {
  return (
    <Preview area="student" title={title}>
      <p className="prose">
        Uploads are unavailable. No files can be submitted in this preview.
      </p>
    </Preview>
  );
}
