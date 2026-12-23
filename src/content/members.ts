export type CuratedMember = {
  id: string;
  name: string;
  role: "President" | "Secretary" | "Treasurer";
  portrait: {
    src: string;
    alt: string;
    approvedForPublicDisplay: boolean;
  } | null;
  instagram: {
    handle: string;
    approvedForPublicDisplay: boolean;
  } | null;
  interests: {
    values: readonly string[];
    approvedForPublicDisplay: boolean;
  } | null;
  publicProfile: {
    username: string;
    approvedForPublicDisplay: boolean;
  } | null;
};

// Curated design content, separate from beta access and member account data.
// Only names and roles were supplied for this preview. Other fields stay null
// until the member has explicitly approved their public display.
export const curatedMembers: readonly CuratedMember[] = [
  {
    id: "aryan-kapil",
    name: "Aryan Kapil",
    role: "President",
    portrait: null,
    instagram: null,
    interests: null,
    publicProfile: null,
  },
  {
    id: "jalaj-maheshwari",
    name: "Jalaj Maheshwari",
    role: "Secretary",
    portrait: null,
    instagram: null,
    interests: null,
    publicProfile: null,
  },
  {
    id: "mantavya-anand",
    name: "Mantavya Anand",
    role: "Secretary",
    portrait: null,
    instagram: null,
    interests: null,
    publicProfile: null,
  },
];

export type PublicMember = {
  id: string;
  name: string;
  role: CuratedMember["role"];
  portrait: { src: string; alt: string } | null;
  instagramUrl: string | null;
  interests: readonly string[] | null;
  profileHref: string | null;
};

export function approvedMember(member: CuratedMember): PublicMember {
  const portrait =
    member.portrait?.approvedForPublicDisplay &&
    /^\/members\/[a-z0-9][a-z0-9._-]*\.(?:avif|jpe?g|png|webp)$/i.test(member.portrait.src) &&
    !member.portrait.src.includes("..") &&
    !!member.portrait.alt.trim()
      ? { src: member.portrait.src, alt: member.portrait.alt.trim() }
      : null;
  const handle = member.instagram?.handle.trim().replace(/^@/, "");
  const instagramUrl =
    member.instagram?.approvedForPublicDisplay &&
    handle &&
    /^[a-zA-Z0-9._]{1,30}$/.test(handle)
      ? `https://www.instagram.com/${handle}/`
      : null;
  const approvedInterests = member.interests?.approvedForPublicDisplay
    ? member.interests.values.map((value) => value.trim()).filter(Boolean)
    : [];
  const interests = approvedInterests.length ? approvedInterests : null;
  const profileHref =
    member.publicProfile?.approvedForPublicDisplay &&
    /^[a-z][a-z0-9_]{2,29}$/.test(member.publicProfile.username)
      ? `/people/${member.publicProfile.username}`
      : null;

  return {
    id: member.id,
    name: member.name,
    role: member.role,
    portrait,
    instagramUrl,
    interests,
    profileHref,
  };
}
