import { areas, type Area } from "@/routes";
import { requireAccount } from "@/server/access";
import styles from "./ActivityPages.module.css";
export async function Preview({
  area,
  title,
  live = false,
  section,
  editorial = false,
  compact = false,
  className = "",
  children,
}: {
  area: Area;
  title: string;
  live?: boolean;
  section?: string;
  editorial?: boolean;
  compact?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  if (area !== "public") await requireAccount(area);
  return (
    <div
      className={`wrap space ${editorial ? styles.page : ""} ${compact ? styles.compact : ""} ${className}`}
      data-area={editorial ? area : undefined}
    >
      <p className="tag">
        {areas[area].label} ·{" "}
        {section ?? (live ? "Photography" : "Synthetic preview")}
      </p>
      <h1>{title}</h1>
      {children}
    </div>
  );
}
