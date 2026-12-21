import "server-only";
import { request, session } from "./access";
import { categories, isUuid, type Category, type Scope } from "@/photography";

export type Photo = {
  id: string;
  width: number;
  height: number;
  metadata: Record<string, number>;
};
export type Post = {
  id: string;
  caption: string;
  category: Category;
  visibility: Scope;
  published: string;
  owner: boolean;
  author: string | null;
  username: string | null;
  likes: number;
  liked: boolean;
  saved: boolean;
  images: Photo[];
};
export type Comment = {
  id: string;
  body: string;
  created: string;
  author: string | null;
  username: string | null;
};
export type Query = Record<string, string | string[] | undefined>;
export type PhotoRPC =
  | "photo_feed"
  | "photo_media"
  | "photo_thread"
  | "photo_reserve"
  | "photo_uploads"
  | "photo_discard"
  | "photo_claim"
  | "photo_publish"
  | "photo_edit"
  | "photo_delete"
  | "photo_engage";
export async function photoRequest(
  name: PhotoRPC,
  args: object,
  token?: string,
) {
  return request("data", "rpc/" + name, token, args);
}
async function read<T>(name: PhotoRPC, args: object): Promise<T> {
  const response = await photoRequest(name, args, (await session())?.token);
  if (!response.ok) throw Error("Could not load photographs.");
  return response.json();
}
export async function feed(
  search: Query,
  options: { publicOnly?: boolean; username?: string; post?: string } = {},
) {
  const category = categories.find((c) => c === search.category);
  const split =
    typeof search.before === "string" ? search.before.split("~") : [];
  const [time, id] = split;
  const cursor =
    time && isUuid(id) && Number.isFinite(Date.parse(time)) ? [time, id] : null;
  const saved = search.view === "saved" && !options.publicOnly;
  const posts = await read<Post[]>("photo_feed", {
    ...(category ? { category_filter: category } : {}),
    ...(options.username ? { photographer: options.username } : {}),
    ...(options.post ? { post_filter: options.post } : {}),
    ...(cursor ? { before_time: cursor[0], before_id: cursor[1] } : {}),
    public_only: !!options.publicOnly,
    saved_only: saved,
  });
  const edge = posts.length > 12 ? posts[11] : null;
  return {
    posts: posts.slice(0, 12),
    category,
    saved,
    next: edge ? edge.published + "~" + edge.id : null,
  };
}
export function thread(post: string) {
  return read<Comment[]>("photo_thread", { post });
}
