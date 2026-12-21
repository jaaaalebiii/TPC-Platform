import { MemberForm, AvatarModeration } from "@/components/IdentityForms";
import { directory, requireAccount } from "@/server/access";
import Link from "next/link";
export const metadata = { title: "Members" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const actor = await requireAccount("admin");
  const raw = Number((await searchParams).page);
  const page = Number.isInteger(raw) && raw > 0 && raw <= 10000 ? raw : 1;
  const members = await directory(page);
  return (
    <div className="wrap space">
      <p className="tag">Committee admin · {actor.title}</p>
      <h1>Members</h1>
      <p>
        President, Secretary and Treasurer have equal access. Changes are
        logged. Suspension ends access for existing sessions.
      </p>
      {!members.length && <p>No members on this page.</p>}
      {members.slice(0, 20).map((member) => (
        <div className="member-card" key={member.id + member.title + member.status}>
          <MemberForm member={member} self={actor.id === member.id} />
          <AvatarModeration member={member} />
        </div>
      ))}
      <nav aria-label="Directory pages" className="gap-4">
        {page > 1 && (
          <Link href={`/admin/members?page=${page - 1}`}>Previous page</Link>
        )}
        {members.length > 20 && (
          <Link href={`/admin/members?page=${page + 1}`}>Next page</Link>
        )}
      </nav>
    </div>
  );
}
