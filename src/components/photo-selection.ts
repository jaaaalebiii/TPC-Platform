import { checkedSizes } from "@/photography";

function previewDimensions(bytes: Uint8Array): [number, number] | null {
  const view = new DataView(bytes.buffer);
  const tag = (offset: number, text: string) =>
    Array.from(text).every(
      (char, i) => bytes[offset + i] === char.charCodeAt(0),
    );
  if (bytes.length >= 33 && tag(0, "\x89PNG\r\n\x1a\n") && tag(12, "IHDR")) {
    for (let pos = 8; pos + 12 <= bytes.length;) {
      if (tag(pos + 4, "acTL")) return null;
      if (tag(pos + 4, "IDAT")) return [view.getUint32(16), view.getUint32(20)];
      pos += 12 + view.getUint32(pos);
    }
  }
  if (bytes.length >= 30 && tag(0, "RIFF") && tag(8, "WEBP")) {
    if (tag(12, "VP8X") && !(view.getUint8(20) & 2))
      return [
        1 + (view.getUint32(24, true) & 0xffffff),
        1 + (view.getUint32(26, true) >>> 8),
      ];
    if (tag(12, "VP8L") && bytes[20] === 0x2f) {
      const packed = view.getUint32(21, true);
      return [1 + (packed & 0x3fff), 1 + ((packed >>> 14) & 0x3fff)];
    }
    if (tag(12, "VP8 ") && tag(23, "\x9d\x01\x2a"))
      return [
        view.getUint16(26, true) & 0x3fff,
        view.getUint16(28, true) & 0x3fff,
      ];
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let pos = 2;
    while (pos + 4 < bytes.length && bytes[pos] === 0xff) {
      while (bytes[pos] === 0xff) pos++;
      if (pos >= bytes.length) break;
      const marker = view.getUint8(pos++);
      if (marker === 0xda || marker === 0xd9 || pos + 2 > bytes.length) break;
      const length = view.getUint16(pos);
      if (length < 2 || pos + length > bytes.length) break;
      if (
        [
          0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd,
          0xce, 0xcf,
        ].includes(marker) &&
        length >= 8
      )
        return [view.getUint16(pos + 5), view.getUint16(pos + 3)];
      pos += length;
    }
  }
  return null;
}

export async function validateSelection(files: File[], expected?: string[]) {
  if (!checkedSizes(files.map((file) => file.size)))
    throw Error("Choose one to five photographs, no more than 20 MB each.");
  if (expected && files.length !== expected.length)
    throw Error("Reselect the original photographs in the same order.");
  const result = [];
  for (const [index, file] of files.entries()) {
    const buffer = await file.arrayBuffer();
    const dimensions = previewDimensions(new Uint8Array(buffer));
    if (
      !dimensions ||
      dimensions.some((n) => n < 1 || n > 10000) ||
      dimensions[0] * dimensions[1] > 24_000_000
    )
      throw Error(
        "Choose still JPEG, PNG or WebP files up to 24 megapixels and 10,000 pixels per side.",
      );
    const hash = Array.from(
      new Uint8Array(await crypto.subtle.digest("SHA-256", buffer)),
      (byte) => byte.toString(16).padStart(2, "0"),
    ).join("");
    if (expected && hash !== expected[index])
      throw Error("Reselect the original photographs in the same order.");
    const decoded = await createImageBitmap(file).catch(() => null);
    if (!decoded) throw Error("A photograph could not be decoded for preview.");
    decoded.close();
    result.push({ file, hash });
  }
  return result;
}
