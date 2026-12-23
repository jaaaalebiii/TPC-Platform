import type { Route } from "next";
import {
  Compass,
  Trophy,
  ImagePlus,
  CalendarDays,
  UserRound,
  type LucideIcon,
} from "lucide-react";
type Destination = { href: Route; label: string };
export const areas = {
  public: { label: "Public site", href: "/" },
  student: { label: "Student community", href: "/student" },
  admin: { label: "Committee admin", href: "/admin" },
} as const satisfies Record<string, Destination>;
export type Area = keyof typeof areas;
export const links = {
  public: [
    { href: "/", label: "Home" },
    { href: "/explore", label: "Explore" },
    { href: "/contests", label: "Contests" },
    { href: "/events", label: "Events" },
    { href: "/about", label: "About" },
    { href: "/members", label: "Members" },
    { href: "/sign-in", label: "Sign in" },
  ],
  student: [
    { href: "/student", label: "Discover", icon: Compass },
    { href: "/student/contests", label: "Contests", icon: Trophy },
    { href: "/student/upload", label: "Upload", icon: ImagePlus },
    { href: "/student/events", label: "Events", icon: CalendarDays },
    { href: "/student/profile", label: "Profile", icon: UserRound },
  ],
  admin: [
    { href: "/admin", label: "Overview" },
    { href: "/admin/contests", label: "Contests & judging" },
    { href: "/admin/announcements", label: "Announcements" },
    { href: "/admin/moderation", label: "Moderation" },
    { href: "/admin/features", label: "Features" },
    { href: "/admin/events", label: "Events" },
    { href: "/admin/members", label: "Members" },
  ],
} as const satisfies {
  [K in Area]: readonly (K extends "student"
    ? Destination & { icon: LucideIcon }
    : Destination)[];
};
