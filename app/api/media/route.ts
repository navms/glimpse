import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { requireApiAuth } from "@/lib/guards";
import { extOf, isSupported, mimeFor, statFile } from "@/lib/paths";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function disposition(name: string): string {
  const ascii = name.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "");
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

async function serve(request: Request, isHead: boolean) {
  const unauthorized = requireApiAuth(request);
  if (unauthorized) return unauthorized;

  const url = new URL(request.url);
  const found = await statFile(url.searchParams.get("path") || "");
  if (!found || !isSupported(found.realPath)) {
    return new Response(null, { status: 404 });
  }

  const file = found.realPath;
  const size = found.stat.size;
  const ext = extOf(file);
  const headers = new Headers({
    "content-type": mimeFor(ext),
    "accept-ranges": "bytes",
    "cache-control": "private, max-age=0, must-revalidate",
  });

  if (url.searchParams.get("download") === "1") {
    headers.set("content-disposition", disposition(path.basename(file)));
  }

  const range = request.headers.get("range");
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    if (match) {
      let start = match[1] ? Number.parseInt(match[1], 10) : 0;
      let end = match[2] ? Number.parseInt(match[2], 10) : size - 1;
      if (!match[1] && match[2]) {
        const length = Number.parseInt(match[2], 10);
        start = Math.max(0, size - length);
        end = size - 1;
      }
      if (
        Number.isNaN(start) ||
        Number.isNaN(end) ||
        start > end ||
        start >= size
      ) {
        return new Response(null, {
          status: 416,
          headers: { "content-range": `bytes */${size}` },
        });
      }
      end = Math.min(end, size - 1);
      headers.set("content-range", `bytes ${start}-${end}/${size}`);
      headers.set("content-length", String(end - start + 1));
      if (isHead) return new Response(null, { status: 206, headers });
      const stream = fs.createReadStream(file, { start, end });
      return new Response(Readable.toWeb(stream) as unknown as ReadableStream, {
        status: 206,
        headers,
      });
    }
  }

  headers.set("content-length", String(size));
  if (isHead) return new Response(null, { status: 200, headers });
  const stream = fs.createReadStream(file);
  return new Response(Readable.toWeb(stream) as unknown as ReadableStream, {
    headers,
  });
}

export function GET(request: Request) {
  return serve(request, false);
}

export function HEAD(request: Request) {
  return serve(request, true);
}
