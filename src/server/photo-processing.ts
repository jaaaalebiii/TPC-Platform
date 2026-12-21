import "server-only";
import { createHash } from "node:crypto";
import sharp, { type Metadata } from "sharp";
import exifr from "exifr";
import { imageLimit } from "@/photography";
import {
  persistPhotoAttempt,
  persistContestAttempt,
  persistAvatarAttempt,
  variants,
  type Variant,
} from "./photo-storage.mjs";
import { avatarCrop, avatarLimit, avatarSizes } from "@/avatar";

class InvalidImage extends Error {}
const maxPixels = 24_000_000;
const objectBudget = 5 * 1024 * 1024;
const keys = ["ISO", "FNumber", "ExposureTime", "FocalLength"] as const;
async function validatedPhoto(request: Request, size: number, hash: string) {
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
  return { source, bytes, header };
}

async function* encodePhoto(
  request: Request,
  size: number,
  hash: string,
  metadata: Record<string, number>,
) {
  const { source, bytes, header } = await validatedPhoto(request, size, hash);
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

async function* encodeContest(request: Request, size: number, hash: string) {
  const { source, bytes } = await validatedPhoto(request, size, hash);
  const output = await source
    .autoOrient()
    .resize({
      width: variants.large,
      height: variants.large,
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality: 90, effort: 4 })
    .toBuffer({ resolveWithObject: true })
    .catch(() => {
      throw new InvalidImage(
        "The contest photograph could not be decoded safely.",
      );
    });
  if (output.data.length > objectBudget || request.signal.aborted)
    throw new InvalidImage(
      "The contest image exceeded its processing limit or was cancelled.",
    );
  const { width, height } = output.info;
  yield { variant: "large" as const, bytes: output.data, width, height };
  yield { variant: "original" as const, bytes, width, height };
  if (request.signal.aborted) throw new InvalidImage("Upload cancelled.");
}

export async function processContestPhoto(
  request: Request,
  id: string,
  key: string,
  size: number,
  hash: string,
) {
  try {
    if (
      !(await persistContestAttempt(
        id,
        key,
        encodeContest(request, size, hash),
      ))
    )
      return {
        status: 409,
        message: "This upload expired, was withdrawn, or the deadline passed.",
      };
    return { status: 200, message: "Submission received." };
  } catch (error) {
    return error instanceof InvalidImage
      ? { status: 422, message: error.message }
      : {
          status: 503,
          message:
            "Image storage is temporarily unavailable. Retry this submission.",
        };
  }
}

async function* encodeAvatar(
  request: Request,
  size: number,
  hash: string,
  centerX: number,
  centerY: number,
  zoom: number,
) {
  if (size > avatarLimit) throw new InvalidImage("Profile pictures must be at most 5 MB.");
  const { source, header } = await validatedPhoto(request, size, hash);
  const rotated = [5, 6, 7, 8].includes(header.orientation ?? 1);
  const rect = avatarCrop(
    rotated ? header.height! : header.width!,
    rotated ? header.width! : header.height!,
    centerX,
    centerY,
    zoom,
  );
  let total = 0;
  for (const [variant, pixels] of Object.entries(avatarSizes) as ["small" | "medium", number][]) {
    if (request.signal.aborted) throw new InvalidImage("Upload cancelled.");
    const bytes = await source.clone().autoOrient().extract(rect)
      .resize(pixels, pixels, { fit: "fill" })
      .webp({ quality: variant === "medium" ? 86 : 82, effort: 4 })
      .toBuffer()
      .catch(() => { throw new InvalidImage("The profile picture could not be decoded safely."); });
    total += bytes.length;
    if (total > objectBudget) throw new InvalidImage("Optimized profile picture exceeds the storage limit.");
    yield { variant, bytes, width: pixels, height: pixels };
  }
  if (request.signal.aborted) throw new InvalidImage("Upload cancelled.");
}

export async function processAvatarPhoto(
  request: Request,
  owner: string,
  key: string,
  size: number,
  hash: string,
  centerX: number,
  centerY: number,
  zoom: number,
) {
  try {
    if (!await persistAvatarAttempt(owner, key, encodeAvatar(request, size, hash, centerX, centerY, zoom)))
      return { status: 409, message: "This profile picture request was superseded. Choose it again." };
    return { status: 200, message: "Profile picture updated." };
  } catch (error) {
    return error instanceof InvalidImage
      ? { status: 422, message: error.message }
      : { status: 503, message: "Profile picture storage is unavailable. Try again." };
  }
}
