import { Preview } from "@/components/Preview";

const title = "Profile";
export const metadata = { title: title + " · Student community" };
export default function Page() {
  return (
    <Preview area="student" title={title}>
      <p className="prose">
        Profiles are unavailable. No student records are connected.
      </p>
    </Preview>
  );
}
