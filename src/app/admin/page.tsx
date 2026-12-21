import { Preview } from "@/components/Preview";
import { links, areas } from "@/routes";
import Link from "next/link";
import { editorial } from "@/server/editorial";
import { requireAccount } from "@/server/access";
import { EditorialForm } from "@/components/EditorialForm";
const title = "Overview";
export const metadata = { title: title + " · Committee admin" };
export default async function Page() {
  await requireAccount("admin");
  const { stats, club } = await editorial("admin");
  return (
    <Preview area="admin" title={title}>
      <dl>
        {Object.entries(stats).map(([label, count]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{count}</dd>
          </div>
        ))}
      </dl>
      {links.admin
        .filter((link) => link.href !== areas.admin.href)
        .map((link) => (
          <Link
            key={link.href}
            className="row justify-between"
            href={link.href}
          >
            {link.label}
            <span aria-hidden>↗</span>
          </Link>
        ))}
      <h2>Edit club information</h2>
      <EditorialForm action="club" label="Save club information">
        <label>
          About
          <textarea
            name="about"
            required
            maxLength={4000}
            defaultValue={club?.about}
          />
        </label>
        <label>
          Committee details
          <textarea
            name="committee"
            required
            maxLength={3000}
            defaultValue={club?.committee}
          />
        </label>
        <label>
          Contact
          <textarea
            name="contact"
            required
            maxLength={1000}
            defaultValue={club?.contact}
          />
        </label>
      </EditorialForm>
    </Preview>
  );
}
