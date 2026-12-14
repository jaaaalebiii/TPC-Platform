import { Preview } from "@/components/Preview";

const title = "Sign in";
export const metadata = { title: title + " · Public site" };
export default function Page() {
  return (
    <Preview area="public" title={title}>
      <p className="prose">
        Sign-in is unavailable. Institutional eligibility and verification are
        pending.
      </p>
    </Preview>
  );
}
