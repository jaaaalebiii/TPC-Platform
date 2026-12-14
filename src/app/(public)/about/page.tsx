import { Preview } from "@/components/Preview";

const title = "About";
export const metadata = { title: title + " · Public site" };
export default function Page() {
  return (
    <Preview area="public" title={title}>
      <div className="prose">
        <p>
          The Photography Club brings students across Symbiosis Institute of
          Technology, Pune together to share photographs, enter contests and
          cover college events.
        </p>
        <h2>Committee</h2>
        <p>
          The president, secretary and treasurer lead the club. Faculty and
          committee members judge contests.
        </p>
        <h2>Contact</h2>
        <p>Club contact details are awaiting confirmation.</p>
      </div>
    </Preview>
  );
}
