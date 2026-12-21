export const titles = [
  "student",
  "president",
  "secretary",
  "treasurer",
] as const;
export type Title = (typeof titles)[number];
export type Member = {
  id: string;
  email: string;
  title: Title;
  status: "active" | "suspended";
  avatar_hidden?: boolean;
  avatar_present?: boolean;
};
export type Profile = {
  username: string;
  display_name: string;
  interests: string;
  bio: string;
  instagram: string;
  website: string;
  visibility: "private" | "campus" | "public";
};
export function institutional(value: string) {
  const email = value.trim().toLowerCase();
  return /^[a-z0-9_+%-]+(\.[a-z0-9_+%-]+)*@sitpune\.edu\.in$/.test(email) &&
    email.indexOf("@") <= 64
    ? email
    : null;
}
export function value(form: FormData, key: string) {
  const v = form.get(key);
  return typeof v === "string" ? v.trim() : "";
}
export function parseProfile(form: FormData): Profile | string {
  const username = value(form, "username").toLowerCase(),
    display_name = value(form, "display_name"),
    bio = value(form, "bio"),
    interests = value(form, "interests"),
    instagram = value(form, "instagram").replace(/^@/, ""),
    website = value(form, "website"),
    visibility = value(form, "visibility");
  if (!/^[a-z][a-z0-9_]{2,29}$/.test(username))
    return "Use 3–30 letters, digits or underscores. Start with a letter.";
  if (
    !display_name ||
    display_name.length > 80 ||
    /[\r\n\t]/.test(display_name)
  )
    return "Enter a display name of up to 80 characters.";
  if (bio.length > 500 || interests.length > 200)
    return "Keep your bio within 500 characters and interests within 200.";
  if (
    instagram &&
    (!/^[a-zA-Z0-9_][a-zA-Z0-9_.]{0,29}$/.test(instagram) ||
      /\.\.|\.$/.test(instagram))
  )
    return "Enter an Instagram handle without a URL.";
  if (
    website &&
    (website.length > 300 ||
      !/^https:\/\/([a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,63}(\/[A-Za-z0-9_./~?&=%+#@-]*)?$/.test(
        website,
      ) ||
      !URL.canParse(website))
  )
    return "Use an HTTPS link with a domain name, without credentials or a port.";
  if (
    visibility !== "private" &&
    visibility !== "campus" &&
    visibility !== "public"
  )
    return "Choose who can view your profile.";
  return {
    username,
    display_name,
    bio,
    interests,
    instagram,
    website,
    visibility,
  };
}
