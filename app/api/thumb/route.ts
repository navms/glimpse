import fs from "node:fs";
import { Readable } from "node:stream";
import { requireApiAuth } from "@/lib/guards";
import { ensureThumb } from "@/lib/thumbs";
import { extOf, kindFor, statFile } from "@/lib/paths";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function size(value: string | null, fallback: number): number {
  const parsed = Number.parseInt(value || "", 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(32, Math.min(2048, parsed));
}

export async function GET(request: Request) {
  const unauthorized = requireApiAuth(request);
  if (unauthorized) return unauthorized;

  const params = new URL(request.url).searchParams;
  const found = await statFile(params.get("path") || "");
  if (!found) return new Response(null, { status: 404 });

  const ext = extOf(found.realPath);
  const kind = kindFor(ext);
  if (!kind) return new Response(null, { status: 404 });

  const w = size(params.get("w"), 480);
  const h = size(params.get("h"), w);

  const out = await ensureThumb(
    found.realPath,
    ext,
    kind,
    found.stat.mtimeMs,
    w,
    h,
  );
  if (!out) return new Response(null, { status: 404 });

  const stream = fs.createReadStream(out);
  return new Response(Readable.toWeb(stream) as unknown as ReadableStream, {
    headers: {
      "content-type": "image/jpeg",
      "cache-control": "private, max-age=31536000, immutable",
    },
  });
}
