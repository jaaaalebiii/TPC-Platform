import type { QueryResult } from "pg";
export const variants: { small: 400; medium: 1000; large: 2400 };
export type Variant = keyof typeof variants;
export const objects: {
  put(key: string, variant: Variant, bytes: Buffer): Promise<void>;
  read(key: string, variant: Variant): Promise<Buffer>;
  remove(key: string, variant: Variant): Promise<void>;
};
export function queryWorker(
  sql: string,
  args?: unknown[],
): Promise<QueryResult>;
export function collectPhotos(
  now?: number,
): Promise<{ drafts: number; removed: number }>;
export function persistPhotoAttempt(
  id: string,
  key: string,
  output: AsyncIterable<{
    variant: Variant;
    bytes: Buffer;
    width: number;
    height: number;
  }>,
  metadata: Record<string, number>,
  dependencies?: { store?: typeof objects; query?: typeof queryWorker },
): Promise<boolean>;
