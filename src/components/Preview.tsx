import { areas, type Area } from "@/routes";
import { requireAccount } from "@/server/access";
export async function Preview({
  area,
  title,
  live = false,
  section,
  children,
}: {
  area: Area;
  title: string;
  live?: boolean;
  section?: string;
  children: React.ReactNode;
}) {
  if (area !== "public") await requireAccount(area);
  return (
    <div className="wrap space">
      <p className="tag">
        {areas[area].label} ·{" "}
        {section ?? (live ? "Photography" : "Synthetic preview")}
      </p>
      <h1>{title}</h1>
      {children}
    </div>
  );
}
