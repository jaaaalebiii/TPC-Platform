import "server-only";
import { createHash } from "node:crypto";
import sharp, { type Metadata } from "sharp";
import exifr from "exifr";
import { imageLimit } from "@/photography";
import {
  persistPhotoAttempt,
  variants,
  type Variant,
} from "./photo-storage.mjs";

class InvalidImage extends Error {}
const maxPixels = 24_000_000;
const objectBudget = 5 * 1024 * 1024;
const keys = ["ISO", "FNumber", "ExposureTime", "FocalLength"] as const;
async function* encodePhoto(
  request: Request,
  size: number,
  hash: string,
  metadata: Record<string, number>,
) {
  if (!request.body || size < 1 || size > imageLimit)
    throw new InvalidImage("Invalid image size.");
  const reader = request.body.getReader();
  const cancelRead = () => void reader.cancel().catch(() => {});
  const deadline = setTimeout(cancelRead, 55_000);
  request.signal.addEventListener("abort", cancelRead, { once: true });
  const bytes = Buffer.allocUnsafe(size);
  let received = 0;
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      if (received + chunk.value.length > size)
        throw new InvalidImage("Image exceeds its reserved size.");
      bytes.set(chunk.value, received);
      received += chunk.value.length;
    }
  } finally {
    clearTimeout(deadline);
    request.signal.removeEventListener("abort", cancelRead);
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
  if (received !== size) throw new InvalidImage("Upload was incomplete.");
  if (request.signal.aborted) throw new InvalidImage("Upload cancelled.");
  if (createHash("sha256").update(bytes).digest("hex") !== hash)
    throw new InvalidImage(
      "The photograph differs from the reserved selection.",
    );

  const source = sharp(bytes, {
    limitInputPixels: maxPixels,
    failOn: "warning",
    pages: 1,
  }).timeout({ seconds: 20 });
  let header: Metadata;
  try {
    header = await source.metadata();
  } catch {
    throw new InvalidImage("This file is not a readable photograph.");
  }
  if (
    !header.format ||
    !["jpeg", "png", "webp"].includes(header.format) ||
    !header.width ||
    !header.height ||
    header.width > 10000 ||
    header.height > 10000 ||
    header.width * header.height > maxPixels ||
    (header.pages ?? 1) > 1
  )
    throw new InvalidImage(
      "Use a still JPEG, PNG or WebP up to 24 megapixels and 10,000 pixels per side.",
    );
  if (header.exif && header.exif.length <= 131072) {
    const tags: Record<string, unknown> | undefined = await exifr
      .parse(bytes, {
        pick: [...keys],
        gps: false,
        ifd1: false,
        xmp: false,
        iptc: false,
        icc: false,
        makerNote: false,
        userComment: false,
      })
      .catch(() => undefined);
    for (const tag of keys) {
      const value = tags?.[tag];
      if (
        typeof value === "number" &&
        Number.isFinite(value) &&
        value > 0 &&
        value < 10_000_000
      )
        metadata[tag] = value;
    }
  }
  let sizeOnDisk = 0;
  for (const variant of Object.keys(variants) as Variant[]) {
    if (request.signal.aborted) throw new InvalidImage("Upload cancelled.");
    let output;
    try {
      output = await source
        .clone()
        .timeout({ seconds: 20 })
        .autoOrient()
        .resize({
          width: variants[variant],
          height: variants[variant],
          fit: "inside",
          withoutEnlargement: true,
        })
        .webp({ quality: variant === "large" ? 88 : 82, effort: 4 })
        .toBuffer({ resolveWithObject: true });
    } catch {
      throw new InvalidImage("The photograph could not be decoded safely.");
    }
    sizeOnDisk += output.data.length;
    if (sizeOnDisk > objectBudget)
      throw new InvalidImage("Optimized image exceeds the storage limit.");
    yield {
      variant,
      bytes: output.data,
      width: output.info.width,
      height: output.info.height,
    };
  }
  if (request.signal.aborted) throw new InvalidImage("Upload cancelled.");
}

export async function processPhoto(
  request: Request,
  id: string,
  key: string,
  size: number,
  hash: string,
) {
  const metadata: Record<string, number> = {};
  try {
    if (
      !(await persistPhotoAttempt(
        id,
        key,
        encodePhoto(request, size, hash, metadata),
        metadata,
      ))
    )
      throw new InvalidImage("The upload expired or was cancelled.");
  } catch (error) {
    if (error instanceof InvalidImage)
      return { status: 422, message: error.message };
    return {
      status: 503,
      message:
        "Image storage is temporarily unavailable. Retry this photograph.",
    };
  }
  return { status: 200, message: "Image ready." };
}
