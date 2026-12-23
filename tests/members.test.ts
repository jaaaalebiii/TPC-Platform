import { describe, expect, it } from "vitest";
import {
  approvedMember,
  curatedMembers,
  type CuratedMember,
} from "../src/content/members";
import { honeycombRows } from "../src/content/member-layout";

describe("curated members gallery", () => {
  it.each([
    [0, []],
    [1, [1]],
    [3, [1, 2]],
    [6, [3, 3]],
    [12, [4, 4, 4]],
  ])("lays out %i members in balanced rows", (count, sizes) => {
    const members = Array.from({ length: count }, (_, id) => ({ id }));
    const rows = honeycombRows(members);
    expect(rows.map((row) => row.length)).toEqual(sizes);
    expect(rows.flat()).toEqual(members);
    expect(rows.every((row) => row.length > 0 && row.length <= 4)).toBe(true);
  });

  it("does not publish personal fields from the supplied preview identities", () => {
    const safe = curatedMembers.map(approvedMember);
    expect(safe.map(({ name, role }) => [name, role])).toEqual([
      ["Aryan Kapil", "President"],
      ["Jalaj Maheshwari", "Secretary"],
      ["Mantavya Anand", "Secretary"],
    ]);
    expect(safe.every((member) =>
      member.portrait === null && member.instagramUrl === null &&
      member.interests === null && member.profileHref === null,
    )).toBe(true);
  });

  it("emits profile and Instagram links only with explicit valid public approval", () => {
    const example: CuratedMember = {
      id: "synthetic-link-test",
      name: "Synthetic Link Test",
      role: "Secretary",
      portrait: {
        src: "/members/synthetic-example.webp",
        alt: "Synthetic test portrait",
        approvedForPublicDisplay: true,
      },
      instagram: { handle: "synthetic_example", approvedForPublicDisplay: true },
      interests: { values: ["Street photography"], approvedForPublicDisplay: true },
      publicProfile: { username: "synthetic_example", approvedForPublicDisplay: true },
    };
    const publicExample = approvedMember(example);
    expect(publicExample.portrait?.src).toBe("/members/synthetic-example.webp");
    expect(publicExample.instagramUrl).toBe(
      "https://www.instagram.com/synthetic_example/",
    );
    expect(publicExample.profileHref).toBe("/people/synthetic_example");
    expect(publicExample.interests).toEqual(["Street photography"]);

    const withheld = approvedMember({
      ...example,
      portrait: { ...example.portrait!, approvedForPublicDisplay: false },
      instagram: { ...example.instagram!, approvedForPublicDisplay: false },
      interests: { ...example.interests!, approvedForPublicDisplay: false },
      publicProfile: { ...example.publicProfile!, approvedForPublicDisplay: false },
    });
    expect(withheld).toMatchObject({
      portrait: null,
      instagramUrl: null,
      interests: null,
      profileHref: null,
    });
  });

  it("rejects external portrait URLs and malformed social/profile identifiers", () => {
    const unsafe: CuratedMember = {
      id: "synthetic-unsafe-test",
      name: "Synthetic Unsafe Test",
      role: "President",
      portrait: {
        src: "https://images.example/portrait.jpg",
        alt: "Not approved local media",
        approvedForPublicDisplay: true,
      },
      instagram: { handle: "javascript:alert(1)", approvedForPublicDisplay: true },
      interests: null,
      publicProfile: { username: "../../admin", approvedForPublicDisplay: true },
    };
    expect(approvedMember(unsafe)).toMatchObject({
      portrait: null,
      instagramUrl: null,
      profileHref: null,
    });

    const traversal: CuratedMember = {
      ...unsafe,
      portrait: {
        src: "/members/../public-logo.webp",
        alt: "Invalid traversal path",
        approvedForPublicDisplay: true,
      },
    };
    expect(approvedMember(traversal).portrait).toBeNull();
  });
});
