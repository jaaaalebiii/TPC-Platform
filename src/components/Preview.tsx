import { areas, type Area } from "@/routes";
import { requireAccount } from "@/server/access";
export async function Preview({
  area,
  title,
  children,
}: {
  area: Area;
  title: string;
  children: React.ReactNode;
}) {
  if (area !== "public") await requireAccount(area);
  return (
    <div className="wrap space">
      <p className="tag">{areas[area].label} · Synthetic preview</p>
      <h1>{title}</h1>
      {children}
    </div>
  );
}
