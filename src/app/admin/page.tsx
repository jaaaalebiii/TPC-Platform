import { Preview } from "@/components/Preview";
import { links, areas } from "@/routes";
import Link from "next/link";
const title = "Overview";
export const metadata = { title: title + " · Committee admin" };
export default function Page() {
  return (
    <Preview area="admin" title={title}>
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
    </Preview>
  );
}
