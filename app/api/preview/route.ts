import fs from "node:fs";
import { Readable } from "node:stream";
import { ensurePreview } from "@/lib/thumbs";
import { CONVERT_EXTS, extOf, statFile } from "@/lib/paths";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const found = await statFile(url.searchParams.get("path") || "");
  if (!found) return new Response(null, { status: 404 });

  const ext = extOf(found.path);
  if (!CONVERT_EXTS.has(ext)) {
    const params = new URLSearchParams({ path: found.path });
    return new Response(null, {
      status: 302,
      headers: {
        location: `/api/media?${params.toString()}`,
        "cache-control": "no-store",
      },
    });
  }

  const out = await ensurePreview(found.path, ext, found.stat.mtimeMs);
  if (!out) return new Response(null, { status: 415 });

  const stream = fs.createReadStream(out);
  return new Response(Readable.toWeb(stream) as unknown as ReadableStream, {
    headers: {
      "content-type": "image/jpeg",
      "cache-control": "public, max-age=31536000, immutable",
    },
  });
}
