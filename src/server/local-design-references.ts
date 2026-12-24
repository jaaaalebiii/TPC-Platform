import "server-only";

export const localDesignReferences = [
  {
    id: "01",
    file: "f9b7ef7a65e93ea75855d332509369cb.jpg",
    width: 736,
    height: 872,
    label: "Chair / shadow",
    alt: "A plastic chair beside a person's cast shadow in hard side light.",
  },
  {
    id: "02",
    file: "cac8768a5539f4773521abdd6b8a8831.jpg",
    width: 736,
    height: 664,
    label: "Motion / faces",
    alt: "Three blurred faces layered in a black-and-white multiple exposure.",
  },
  {
    id: "03",
    file: "af84be25687136702b3d51ae2e04112d.jpg",
    width: 1200,
    height: 1755,
    label: "Headland / light",
    alt: "A lighthouse beyond a green headland and white sea cliffs.",
  },
  {
    id: "04",
    file: "a38e2e04bbcacdcb63fa2697d6aa3339.jpg",
    width: 474,
    height: 711,
    label: "Wings / sky",
    alt: "Two white birds in flight against a clear blue sky.",
  },
  {
    id: "05",
    file: "8cedaf6eba69480b0807e8b04094751e.jpg",
    width: 736,
    height: 981,
    label: "Camera / canopy",
    alt: "A camera and hands seen from below beneath a forest canopy.",
  },
  {
    id: "06",
    file: "76de512c52f2d3958934b69cedcea5c7.jpg",
    width: 600,
    height: 750,
    label: "Street / sunbeam",
    alt: "A solitary passerby crossing a dark street in a shaft of sunlight.",
  },
  {
    id: "07",
    file: "735d25a509b3422fccd9a133e85e7e49.jpg",
    width: 605,
    height: 756,
    label: "Architecture / symmetry",
    alt: "Symmetrical monochrome buildings frame a small plane in the sky.",
  },
  {
    id: "08",
    file: "19b1b8ccd2a7c6676bcaf0940376cc05.jpg",
    width: 720,
    height: 1247,
    label: "Bridge / reflection",
    alt: "A bridge, figures and a mountain reflected in misty water.",
  },
] as const;

export function localReferencePreviewEnabled() {
  return (
    process.env.NODE_ENV === "development" &&
    process.env.TPC_LOCAL_DESIGN_REFERENCES === "1"
  );
}

export function isLoopbackHost(host: string | null) {
  if (!host) return false;
  try {
    const hostname = new URL(`http://${host}`).hostname.toLowerCase();
    return ["localhost", "127.0.0.1", "::1", "[::1]"].includes(hostname);
  } catch {
    return false;
  }
}
