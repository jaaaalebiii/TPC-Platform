"use client";
import { useRef, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { Menu, X, ChevronDown, ArrowUpRight } from "lucide-react";
import { areas, links, type Area } from "@/routes";

export function Disclosure({
  label,
  icon,
  children,
}: {
  label: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <div
      className="relative"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          setOpen(false);
          trigger.current?.focus();
        }
      }}
    >
      <button ref={trigger} aria-expanded={open} onClick={() => setOpen(!open)}>
        {label === "Menu" ? open ? <X /> : <Menu /> : null}
        {icon}
        {label}
        {label !== "Menu" && <ChevronDown size={16} />}
      </button>
      {open && (
        <div
          className="pop"
          onClick={(event) => {
            if ((event.target as HTMLElement).closest("a")) setOpen(false);
          }}
        >
          {children}
        </div>
      )}
    </div>
  );
}

export function Navigation({
  area,
  signedIn,
}: {
  area: Area;
  signedIn: boolean;
}) {
  const current = usePathname();
  return (
    <nav aria-label={areas[area].label}>
      {links[area].map((item) => {
        const { href, label } = item;
        if (href === "/sign-in" && signedIn) return null;
        const Icon = "icon" in item ? item.icon : null;
        return (
          <Link
            key={href}
            href={href}
            aria-current={current === href ? "page" : undefined}
          >
            {Icon && <Icon size={19} />}
            {label}
            {href === "/sign-in" && <ArrowUpRight size={16} />}
          </Link>
        );
      })}
    </nav>
  );
}
