import { Preview } from "@/components/Preview";
import { editorial } from "@/server/editorial";

const title = "About";
export const metadata = { title: title + " · Public site" };
export default async function Page() {
  const { club } = await editorial("public");
  return (
    <Preview area="public" title={title}>
      {club ? (
        <div className="prose">
          <p>{club.about}</p>
          <h2>Committee</h2>
          <p>{club.committee}</p>
          <h2>Contact</h2>
          <p>{club.contact}</p>
        </div>
      ) : (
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
      )}
    </Preview>
  );
}
