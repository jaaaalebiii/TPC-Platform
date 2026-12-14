import { areas, type Area } from "@/routes";
export function Preview({
  area,
  title,
  children,
}: {
  area: Area;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="wrap space">
      <p className="tag">{areas[area].label} · Synthetic preview</p>
      <h1>{title}</h1>
      {children}
    </div>
  );
}
