import path from "node:path";
import {
  configuredRoots,
  ensureIndexLoaded,
  ensureScanStarted,
  getFolderGroupedItems,
  getIndexIfReady,
  getScanState,
} from "@/lib/index";
import { requireApiAuth } from "@/lib/guards";
import { safeResolve } from "@/lib/paths";
import type { MediaItem } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const unauthorized = requireApiAuth(request);
  if (unauthorized) return unauthorized;

  const params = new URL(request.url).searchParams;
  const folder = (params.get("path") || "").trim();
  const q = (params.get("q") || "").trim().toLowerCase();
  const groupByFolder = (params.get("group") || "").trim() === "folder";
  const offset = Math.max(
    0,
    Math.min(1_000_000, Number.parseInt(params.get("offset") || "0", 10) || 0),
  );
  const limit = Math.max(
    1,
    Math.min(200, Number.parseInt(params.get("limit") || "120", 10) || 120),
  );

  const folderPath = folder ? safeResolve(folder) : null;
  if (folder && !folderPath) {
    return Response.json({ error: "文件夹不在媒体根目录内" }, { status: 400 });
  }

  await ensureIndexLoaded();
  const index = getIndexIfReady();
  if (!index) {
    ensureScanStarted();
    const scanState = getScanState();
    if (scanState.error && !scanState.running) {
      return Response.json(
        { error: `索引失败：${scanState.error}` },
        { status: 500 },
      );
    }
    return Response.json(
      {
        total: 0,
        offset,
        hasMore: false,
        items: [],
        roots: await configuredRoots(),
        scanning: true,
        scanFound: scanState.found,
        scanIndexed: scanState.indexed,
        scanError: scanState.error,
      },
      { headers: { "cache-control": "no-store" } },
    );
  }

  const terms = q
    ? Array.from(new Set([q, q.replaceAll(".", "-"), q.replaceAll("-", ".")]))
    : null;
  const matchesQuery = (item: MediaItem) => {
    if (!terms) return true;
    const rel = item.rel.toLowerCase();
    const name = item.name.toLowerCase();
    return terms.some(
      (term) =>
        rel.includes(term) || name.includes(term) || item.date.includes(term),
    );
  };

  if (groupByFolder) {
    const ordered = getFolderGroupedItems(folderPath);
    const matched = terms ? ordered.filter(matchesQuery) : ordered;
    const items = matched.slice(offset, offset + limit);
    return Response.json(
      {
        total: matched.length,
        offset,
        hasMore: offset + items.length < matched.length,
        items,
        roots: index.roots,
      },
      { headers: { "cache-control": "no-store" } },
    );
  }

  let list: MediaItem[] = index.items;
  if (folderPath) {
    list = list.filter(
      (item) =>
        item.path === folderPath ||
        item.path.startsWith(folderPath + path.sep),
    );
  }
  if (terms) list = list.filter(matchesQuery);

  const items = list.slice(offset, offset + limit);
  return Response.json(
    {
      total: list.length,
      offset,
      hasMore: offset + items.length < list.length,
      items,
      roots: index.roots,
    },
    { headers: { "cache-control": "no-store" } },
  );
}
