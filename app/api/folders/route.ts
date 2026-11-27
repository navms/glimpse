import path from "node:path";
import {
  configuredRoots,
  ensureIndexLoaded,
  ensureScanStarted,
  getIndexIfReady,
  getScanState,
} from "@/lib/index";
import { getRoots } from "@/lib/roots";
import { requireApiAuth } from "@/lib/guards";
import { safeResolve } from "@/lib/paths";
import type { FolderNode } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const unauthorized = requireApiAuth(request);
  if (unauthorized) return unauthorized;

  const params = new URL(request.url).searchParams;
  const target = (params.get("path") || "").trim();
  await ensureIndexLoaded();
  const index = getIndexIfReady();
  if (!index) {
    ensureScanStarted();
    const scanState = getScanState();
    const roots = await configuredRoots();
    if (!target) {
      return Response.json({
        path: null,
        nodes: roots.map((root) => ({
          path: root.path,
          name: root.name,
          count: root.count,
        })),
        ancestors: [],
        parent: null,
        directCount: 0,
        total: 0,
        scanning: true,
        scanFound: scanState.found,
        scanIndexed: scanState.indexed,
      });
    }

    const resolved = safeResolve(target);
    if (!resolved) {
      return Response.json(
        { error: "文件夹不在媒体根目录内" },
        { status: 400 },
      );
    }
    const root = getRoots()
      .filter((entry) => resolved === entry || resolved.startsWith(entry + path.sep))
      .sort((a, b) => b.length - a.length)[0];
    if (!root) {
      return Response.json({ error: "未知文件夹" }, { status: 400 });
    }
    return Response.json({
      path: resolved,
      nodes: [],
      ancestors: [],
      parent: resolved === root ? null : path.dirname(resolved),
      directCount: 0,
      total: 0,
      scanning: true,
      scanFound: scanState.found,
      scanIndexed: scanState.indexed,
    });
  }

  if (!target) {
    const nodes: FolderNode[] = index.roots.map((root) => ({
      path: root.path,
      name: root.name,
      count: root.count,
    }));
    return Response.json({
      path: null,
      nodes,
      ancestors: [],
      parent: null,
      directCount: 0,
      total: index.items.length,
    });
  }

  const resolved = safeResolve(target);
  if (!resolved) {
    return Response.json({ error: "文件夹不在媒体根目录内" }, { status: 400 });
  }

  const root = getRoots()
    .filter((r) => resolved === r || resolved.startsWith(r + path.sep))
    .sort((a, b) => b.length - a.length)[0];

  if (!root) {
    return Response.json({ error: "未知文件夹" }, { status: 400 });
  }

  const under = index.items.filter(
    (item) =>
      item.path === resolved ||
      item.path.startsWith(resolved + path.sep),
  );

  const counts = new Map<string, number>();
  let directCount = 0;
  for (const item of under) {
    const rel = path.relative(resolved, item.path);
    if (!rel || !rel.includes(path.sep)) {
      directCount += 1;
      continue;
    }
    const segment = rel.split(path.sep)[0];
    const child = path.join(resolved, segment);
    counts.set(child, (counts.get(child) || 0) + 1);
  }

  const nodes: FolderNode[] = Array.from(counts, ([child, count]) => ({
    path: child,
    name: path.basename(child),
    count,
  })).sort((a, b) => a.name.localeCompare(b.name, "zh-Hans-CN"));

  const ancestors: FolderNode[] = [];
  if (resolved !== root) {
    ancestors.push({
      path: root,
      name: path.basename(root),
      count: 0,
    });
    const segments = path.relative(root, resolved).split(path.sep);
    let cursor = root;
    for (const segment of segments.slice(0, -1)) {
      cursor = path.join(cursor, segment);
      ancestors.push({
        path: cursor,
        name: path.basename(cursor),
        count: 0,
      });
    }
  }

  return Response.json({
    path: resolved,
    nodes,
    ancestors,
    parent: resolved === root ? null : path.dirname(resolved),
    directCount,
    total: under.length,
  });
}
