import { readFile } from "node:fs/promises";
import { join } from "node:path";
import {
  isLoopbackHost,
  localDesignReferences,
  localReferencePreviewEnabled,
} from "@/server/local-design-references";

export const dynamic = "force-dynamic";

const privateHeaders = {
  "Cache-Control": "private, no-store, max-age=0",
  "Content-Type": "image/jpeg",
  "Cross-Origin-Resource-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
};

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (
    !localReferencePreviewEnabled() ||
    !isLoopbackHost(request.headers.get("host"))
  ) {
    return new Response(null, { status: 404, headers: privateHeaders });
  }

  const reference = localDesignReferences.find((photo) => photo.id === id);
  if (!reference)
    return new Response(null, { status: 404, headers: privateHeaders });

  try {
    const bytes = await readFile(
      join(process.cwd(), "design-references", "m8", reference.file),
    );
    return new Response(new Uint8Array(bytes), { headers: privateHeaders });
  } catch {
    return new Response(null, { status: 404, headers: privateHeaders });
  }
}
