export const photos = [
  {
    width: 762,
    height: 506,
    slug: "first-light",
    title: "First Light",
    category: "Landscape",
    credit: "Mira Sen",
    alt: "Hiker in red above misty mountain ridges at sunrise",
  },
  {
    width: 762,
    height: 506,
    slug: "crossing",
    title: "Crossing Lines",
    category: "Street",
    credit: "Dev Kale",
    alt: "A cyclist passes between diagonal shadows in black and white",
  },
  {
    width: 762,
    height: 506,
    slug: "last-bus",
    title: "Last Bus Home",
    category: "Street",
    credit: "Tara Roy",
    alt: "A passenger silhouetted in a red bus streaking past at night",
  },
  {
    width: 762,
    height: 506,
    slug: "wind",
    title: "Into the Wind",
    category: "Portrait",
    credit: "Mira Sen",
    alt: "Monochrome profile of a woman with windblown hair",
  },
] as const;
export type Photo = (typeof photos)[number];
export function byCategory(category: string) {
  return photos.filter(
    (photo) => category === "All" || photo.category === category,
  );
}
export const activities = [
  {
    type: "contest",
    name: "Light & Shadow",
    detail:
      "Use a single light source to turn an ordinary object into a graphic composition.",
    date: "18 Jan",
  },
  {
    type: "event",
    name: "Old City Photowalk",
    detail:
      "Follow the morning light through Pune’s lanes and practise framing street scenes.",
    date: "24 Jan",
  },
] as const;
