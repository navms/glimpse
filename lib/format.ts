import type { MediaItem } from "./types";

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

export function thumbUrl(item: MediaItem, w: number, h = w): string {
  const params = new URLSearchParams({
    path: item.path,
    v: String(Math.round(item.mtime)),
    w: String(w),
    h: String(h),
  });
  return `/api/thumb?${params.toString()}`;
}

export function previewUrl(item: MediaItem): string {
  const params = new URLSearchParams({
    path: item.path,
    v: String(Math.round(item.mtime)),
  });
  return `/api/preview?${params.toString()}`;
}

export function mediaUrl(item: MediaItem, download = false): string {
  const params = new URLSearchParams({ path: item.path });
  if (download) params.set("download", "1");
  return `/api/media?${params.toString()}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const exponent = Math.min(
    units.length - 1,
    Math.floor(Math.log(bytes) / Math.log(1024)),
  );
  const value = bytes / 1024 ** exponent;
  return `${value >= 10 ? Math.round(value) : value.toFixed(1)} ${units[exponent]}`;
}

export function timeOf(ts: number): string {
  const d = new Date(ts);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function dayLabel(date: string): string {
  return date.replaceAll("-", ".");
}

export function extLabel(ext: string): string {
  return ext.toUpperCase();
}

export function folderOf(item: MediaItem): string {
  const parts = item.rel.split("/").slice(0, -1);
  return parts.length ? parts.join(" / ") : item.root.split("/").pop() || "";
}

export function basenameOf(path: string): string {
  const parts = path.split("/").filter(Boolean);
  return parts[parts.length - 1] || path;
}
