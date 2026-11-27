import fs from "node:fs";
import path from "node:path";
import { getRoots } from "./roots";

export const IMAGE_EXTS = new Set([
  "jpg",
  "jpeg",
  "png",
  "heic",
  "heif",
  "webp",
  "gif",
  "avif",
  "tif",
  "tiff",
  "bmp",
]);

export const VIDEO_EXTS = new Set([
  "mp4",
  "mov",
  "m4v",
  "webm",
  "ogv",
  "3gp",
]);

export const CONVERT_EXTS = new Set(["heic", "heif", "tif", "tiff"]);

export function extOf(file: string): string {
  return path.extname(file).slice(1).toLowerCase();
}

export function isSupported(file: string): boolean {
  const ext = extOf(file);
  return IMAGE_EXTS.has(ext) || VIDEO_EXTS.has(ext);
}

/** Resolves input and guarantees it lives inside one of the configured roots. */
export function safeResolve(input: string): string | null {
  if (!input || input.includes("\0")) return null;
  const resolved = path.resolve(input);
  for (const root of getRoots()) {
    if (resolved === root || resolved.startsWith(root + path.sep)) {
      return resolved;
    }
  }
  return null;
}

/**
 * Resolves a path that may not exist yet (used by restore). The nearest
 * existing ancestor is realpath-resolved and must stay inside a configured
 * root, so a symlinked parent cannot redirect the write outside the library.
 */
export async function safeResolveForWrite(
  input: string,
): Promise<string | null> {
  if (!input || input.includes("\0")) return null;
  const resolved = path.resolve(input);

  const realRoots = await Promise.all(
    getRoots().map(async (root) => {
      try {
        return await fs.promises.realpath(root);
      } catch {
        return root;
      }
    }),
  );

  const tail: string[] = [];
  let cursor = resolved;
  while (true) {
    let real: string | null = null;
    try {
      real = await fs.promises.realpath(cursor);
    } catch {
      real = null;
    }
    if (real) {
      const inside = realRoots.some(
        (root) => real === root || real.startsWith(root + path.sep),
      );
      if (!inside) return null;
      return tail.length ? path.join(real, ...tail.reverse()) : real;
    }
    const parent = path.dirname(cursor);
    if (parent === cursor) return null;
    tail.push(path.basename(cursor));
    cursor = parent;
  }
}

export async function statFile(input: string) {
  const resolved = safeResolve(input);
  if (!resolved) return null;
  try {
    const real = await fs.promises.realpath(/* turbopackIgnore: true */ resolved);
    let inside = false;
    for (const root of getRoots()) {
      let realRoot = root;
      try {
        realRoot = await fs.promises.realpath(
          /* turbopackIgnore: true */ root,
        );
      } catch {
        // a missing root simply cannot contain the file
      }
      if (real === realRoot || real.startsWith(realRoot + path.sep)) {
        inside = true;
        break;
      }
    }
    if (!inside) return null;
    const stat = await fs.promises.stat(real);
    if (!stat.isFile()) return null;
    return { path: resolved, realPath: real, stat };
  } catch {
    return null;
  }
}

export function mimeFor(ext: string): string {
  switch (ext) {
    case "jpg":
    case "jpeg":
      return "image/jpeg";
    case "png":
      return "image/png";
    case "webp":
      return "image/webp";
    case "gif":
      return "image/gif";
    case "avif":
      return "image/avif";
    case "heic":
      return "image/heic";
    case "heif":
      return "image/heif";
    case "tif":
    case "tiff":
      return "image/tiff";
    case "bmp":
      return "image/bmp";
    case "mp4":
    case "m4v":
      return "video/mp4";
    case "mov":
      return "video/quicktime";
    case "webm":
      return "video/webm";
    case "ogv":
      return "video/ogg";
    case "3gp":
      return "video/3gpp";
    default:
      return "application/octet-stream";
  }
}

export function kindFor(ext: string): "image" | "video" | null {
  if (IMAGE_EXTS.has(ext)) return "image";
  if (VIDEO_EXTS.has(ext)) return "video";
  return null;
}
