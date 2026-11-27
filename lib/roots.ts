import os from "node:os";
import path from "node:path";

function expand(input: string): string {
  const value = input.trim();
  if (!value) return "";
  if (value === "~") return os.homedir();
  if (value.startsWith("~/")) return path.join(os.homedir(), value.slice(2));
  return value;
}

/**
 * The single library root. A huge archive is scanned recursively beneath it.
 * GLIMPSE_ROOT is the supported setting; GLIMPSE_ROOTS remains for legacy
 * multi-root configs.
 */
export function getRoots(): string[] {
  const single = (process.env.GLIMPSE_ROOT || "").trim();
  if (single) {
    return [path.resolve(expand(single))];
  }

  const raw = (process.env.GLIMPSE_ROOTS || "").trim();
  if (raw) {
    return Array.from(
      new Set(
        raw
          .split(path.delimiter)
          .map(expand)
          .filter(Boolean)
          .map((p) => path.resolve(p)),
      ),
    );
  }

  return [path.join(os.homedir(), "Pictures")];
}

export function rootsKey(): string {
  return getRoots().join("|");
}

export function rootsConfigured(): boolean {
  return Boolean(
    (process.env.GLIMPSE_ROOT || "").trim() ||
      (process.env.GLIMPSE_ROOTS || "").trim(),
  );
}

export function cacheDir(): string {
  return path.join(process.cwd(), ".glimpse-cache");
}

export function thumbDir(): string {
  return path.join(cacheDir(), "thumbs");
}

export function previewDir(): string {
  return path.join(cacheDir(), "previews");
}

export function trashDir(): string {
  return path.join(os.homedir(), ".Trash");
}
