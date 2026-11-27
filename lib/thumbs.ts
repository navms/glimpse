import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { previewDir, thumbDir } from "./roots";

const MAX_PARALLEL = 4;
let active = 0;
const waiting: Array<() => void> = [];
const pending = new Map<string, Promise<string | null>>();

async function withSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (active >= MAX_PARALLEL) {
    await new Promise<void>((resolve) => waiting.push(resolve));
  }
  active += 1;
  try {
    return await fn();
  } finally {
    active -= 1;
    waiting.shift()?.();
  }
}

function run(command: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    execFile(
      command,
      args,
      { timeout: 45_000, maxBuffer: 16 * 1024 * 1024 },
      (error) => {
        if (error) reject(error);
        else resolve();
      },
    );
  });
}

async function exists(file: string): Promise<boolean> {
  try {
    await fs.promises.access(file);
    return true;
  } catch {
    return false;
  }
}

function hash(input: string): string {
  return crypto.createHash("sha1").update(input).digest("hex").slice(0, 40);
}

async function makeImageThumb(
  src: string,
  ext: string,
  out: string,
  w: number,
  h: number,
): Promise<void> {
  // ImageIO via sips is the fast path for camera files on macOS; the
  // browser's object-fit does the square cropping.
  if (["jpg", "jpeg", "heic", "heif"].includes(ext)) {
    try {
      await run("sips", [
        "-s",
        "format",
        "jpeg",
        "-Z",
        String(Math.max(w, h)),
        src,
        "--out",
        out,
      ]);
      return;
    } catch {
      // fall through to ImageMagick
    }
  }

  try {
    await run("magick", [
      src,
      "-auto-orient",
      "-background",
      "#0B0B0C",
      "-alpha",
      "remove",
      "-alpha",
      "off",
      "-thumbnail",
      `${w}x${h}^`,
      "-gravity",
      "center",
      "-extent",
      `${w}x${h}`,
      "-strip",
      "-quality",
      "80",
      out,
    ]);
    return;
  } catch {
    // ImageMagick is not guaranteed; sips ships with macOS.
  }
  const size = Math.max(w, h);
  await run("sips", ["-s", "format", "jpeg", "-Z", String(size), src, "--out", out]);
}

async function makeVideoThumb(
  src: string,
  out: string,
  w: number,
  h: number,
): Promise<void> {
  const filter = `scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h}`;
  try {
    await run("ffmpeg", [
      "-hide_banner",
      "-loglevel",
      "error",
      "-ss",
      "0.5",
      "-i",
      src,
      "-frames:v",
      "1",
      "-vf",
      filter,
      "-q:v",
      "4",
      "-y",
      out,
    ]);
  } catch {
    await run("ffmpeg", [
      "-hide_banner",
      "-loglevel",
      "error",
      "-i",
      src,
      "-frames:v",
      "1",
      "-vf",
      filter,
      "-q:v",
      "4",
      "-y",
      out,
    ]);
  }
}

export async function ensureThumb(
  src: string,
  ext: string,
  kind: "image" | "video",
  mtimeMs: number,
  w: number,
  h: number,
): Promise<string | null> {
  const dir = thumbDir();
  await fs.promises.mkdir(dir, { recursive: true, mode: 0o700 });
  await fs.promises.chmod(dir, 0o700).catch(() => undefined);
  const out = path.join(
    dir,
    `${hash(`${src}|${mtimeMs}|${w}x${h}`)}.jpg`,
  );
  if (await exists(out)) return out;
  const inflight = pending.get(out);
  if (inflight) return inflight;

  const job = withSlot(async () => {
    if (await exists(out)) return out;
    try {
      if (kind === "video") await makeVideoThumb(src, out, w, h);
      else await makeImageThumb(src, ext, out, w, h);
      return (await exists(out)) ? out : null;
    } catch {
      try {
        await fs.promises.unlink(out);
      } catch {
        // ignore partial output
      }
      return null;
    }
  }).finally(() => pending.delete(out));

  pending.set(out, job);
  return job;
}

export async function ensurePreview(
  src: string,
  ext: string,
  mtimeMs: number,
): Promise<string | null> {
  if (!["heic", "heif", "tif", "tiff"].includes(ext)) return null;
  const dir = previewDir();
  await fs.promises.mkdir(dir, { recursive: true, mode: 0o700 });
  await fs.promises.chmod(dir, 0o700).catch(() => undefined);
  const out = path.join(dir, `${hash(`preview|${src}|${mtimeMs}`)}.jpg`);
  if (await exists(out)) return out;
  const inflight = pending.get(out);
  if (inflight) return inflight;

  const job = withSlot(async () => {
    if (await exists(out)) return out;
    try {
      await run("magick", [
        src,
        "-auto-orient",
        "-background",
        "#0B0B0C",
        "-alpha",
        "remove",
        "-alpha",
        "off",
        "-resize",
        "2560x2560>",
        "-strip",
        "-quality",
        "86",
        out,
      ]);
    } catch {
      try {
        await run("sips", [
          "-s",
          "format",
          "jpeg",
          "-Z",
          "2560",
          src,
          "--out",
          out,
        ]);
      } catch {
        return null;
      }
    }
    return (await exists(out)) ? out : null;
  }).finally(() => pending.delete(out));

  pending.set(out, job);
  return job;
}
