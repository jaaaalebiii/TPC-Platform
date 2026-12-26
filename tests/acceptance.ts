// Independent route contract. Keep copy expectations explicit rather than
// deriving them from page components.
export const expectations = [
  ["/", "Public site", "Home", "A few frames"],
  [
    "/explore",
    "Public site",
    "Explore",
    "The public collection",
  ],
  [
    "/contests",
    "Public site",
    "Contests",
    "Browse scheduled competitions and published results.",
  ],
  [
    "/events",
    "Public site",
    "Events",
    "Browse upcoming workshops, photowalks and club events.",
  ],
  [
    "/about",
    "Public site",
    "About",
    "A campus photography community",
  ],
  ["/members", "Public site", "Members", "The people behind the lens."],
  ["/sign-in", "Public site", "Sign in", "Use your @sitpune.edu.in email"],
  [
    "/student",
    "Student community",
    "Discover",
    "A closer view of photographs shared with the campus community.",
  ],
  [
    "/student/contests",
    "Student community",
    "Contests",
    "Contest history and entries",
  ],
  ["/student/upload", "Student community", "Upload", "Publish photographs"],
  [
    "/student/events",
    "Student community",
    "Events",
    "Upcoming events and history",
  ],
  ["/student/profile", "Student community", "Profile", "Edit profile"],
  ["/admin", "Committee admin", "Overview", "Quick actions"],
  [
    "/admin/contests",
    "Committee admin",
    "Contests & judging",
    "Manage competitions, assigned judges and result publication.",
  ],
  [
    "/admin/announcements",
    "Committee admin",
    "Announcements",
    "New announcement",
  ],
  [
    "/admin/moderation",
    "Committee admin",
    "Moderation",
    "Recent audit history",
  ],
  ["/admin/features", "Committee admin", "Features", "Capture of the Day"],
  [
    "/admin/events",
    "Committee admin",
    "Events",
    "Manage events, registrations, waitlists and attendance.",
  ],
  [
    "/admin/members",
    "Committee admin",
    "Members",
    "President, Secretary and Treasurer have equal access.",
  ],
] as const;
