import fs from "node:fs";
import path from "node:path";
import { cacheDir, getRoots, rootsKey } from "./roots";
import { readExifDate } from "./exif";
import { decorateFolderGroups } from "./groups";
import { extOf, isSupported, kindFor } from "./paths";
import type { MediaItem, RootInfo } from "./types";

const VERSION = 1;
const TTL_HOURS = Number(process.env.GLIMPSE_SCAN_TTL_HOURS ?? 6);
const TTL = Number.isFinite(TTL_HOURS)
  ? Math.max(0, TTL_HOURS) * 60 * 60 * 1000
  : 6 * 60 * 60 * 1000;

const SCAN_CONCURRENCY = Math.max(
  2,
  Math.min(32, Number(process.env.GLIMPSE_SCAN_CONCURRENCY) || 12),
);

const SKIP_DIR_NAMES = new Set([
  "node_modules",
  ".git",
  ".Trash",
  "@eaDir",
  "#recycle",
  ".thumbnails",
  ".glimpse-cache",
]);

const SKIP_DIR_SUFFIXES = [
  ".photoslibrary",
  ".lrdata",
  ".lrprev",
  ".thumbnails",
  ".noindex",
];

export interface IndexCache {
  key: string;
  items: MediaItem[];
  roots: RootInfo[];
  size: number;
  builtAt: number;
}

interface PersistedIndex {
  version: number;
  key: string;
  items: MediaItem[];
  roots: RootInfo[];
  size: number;
  builtAt: number;
}

export interface ScanState {
  running: boolean;
  found: number;
  indexed: number;
  startedAt: number;
  finishedAt: number;
  error: string | null;
}

let cache: IndexCache | null = null;
let building: Promise<IndexCache> | null = null;
let revision = 0;
let loaded = false;
let loadPromise: Promise<void> | null = null;
let persistTimer: NodeJS.Timeout | null = null;

const scan: ScanState = {
  running: false,
  found: 0,
  indexed: 0,
  startedAt: 0,
  finishedAt: 0,
  error: null,
};

function indexFile(): string {
  return path.join(cacheDir(), "index.json");
}

function shouldSkipDir(name: string): boolean {
  if (name.startsWith(".")) return true;
  if (SKIP_DIR_NAMES.has(name)) return true;
  return SKIP_DIR_SUFFIXES.some((suffix) => name.endsWith(suffix));
}

async function collectFiles(root: string): Promise<string[]> {
  const files: string[] = [];
  const walk = async (dir: string) => {
    let entries: fs.Dirent[];
    try {
      entries = await fs.promises.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (shouldSkipDir(entry.name)) continue;
        await walk(full);
      } else if (entry.isFile()) {
        if (entry.name.startsWith(".")) continue;
        if (isSupported(entry.name)) {
          files.push(full);
          scan.found += 1;
        }
      }
    }
  };
  await walk(root);
  return files;
}

async function mapLimit<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const out = new Array<R>(items.length);
  let cursor = 0;
  const workers = Array.from(
    { length: Math.min(limit, Math.max(1, items.length)) },
    async () => {
      while (true) {
        const index = cursor++;
        if (index >= items.length) return;
        out[index] = await fn(items[index], index);
      }
    },
  );
  await Promise.all(workers);
  return out;
}

function dayString(ts: number): string {
  const d = new Date(ts);
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${month}-${day}`;
}

async function toItem(root: string, file: string): Promise<MediaItem | null> {
  try {
    const stat = await fs.promises.stat(file);
    const ext = extOf(file);
    const kind = kindFor(ext);
    if (!kind) return null;
    let ts = stat.mtimeMs;
    if (
      process.env.GLIMPSE_EXIF === "1" &&
      (ext === "jpg" || ext === "jpeg")
    ) {
      const exif = await readExifDate(file);
      if (exif && exif <= Date.now() + 86_400_000) ts = exif;
    }
    return {
      id: file,
      path: file,
      root,
      rel: path.relative(root, file),
      name: path.basename(file),
      ext,
      kind,
      mtime: stat.mtimeMs,
      ts,
      date: dayString(ts),
      size: stat.size,
    };
  } catch {
    return null;
  }
}

async function build(key: string): Promise<IndexCache> {
  const roots = getRoots();
  const items: MediaItem[] = [];
  const rootInfos: RootInfo[] = [];

  for (const root of roots) {
    let missing = false;
    try {
      const stat = await fs.promises.stat(root);
      missing = !stat.isDirectory();
    } catch {
      missing = true;
    }

    let rootItems: MediaItem[] = [];
    if (!missing) {
      const files = await collectFiles(root);
      const mapped = await mapLimit(files, SCAN_CONCURRENCY, async (file) => {
        const item = await toItem(root, file);
        scan.indexed += 1;
        return item;
      });
      rootItems = mapped.filter((item): item is MediaItem => Boolean(item));
    }

    items.push(...rootItems);
    rootInfos.push({
      path: root,
      name: path.basename(root),
      count: rootItems.length,
      missing,
    });
  }

  items.sort(
    (a, b) => b.ts - a.ts || b.mtime - a.mtime || a.path.localeCompare(b.path),
  );
  const size = items.reduce((sum, item) => sum + item.size, 0);
  return { key, items, roots: rootInfos, size, builtAt: Date.now() };
}

async function savePersisted(next: IndexCache): Promise<void> {
  if (next.roots.every((root) => root.missing)) return;
  try {
    await fs.promises.mkdir(cacheDir(), { recursive: true, mode: 0o700 });
    await fs.promises.chmod(cacheDir(), 0o700).catch(() => undefined);
    const file = indexFile();
    const tmp = `${file}.${process.pid}.tmp`;
    const payload: PersistedIndex = {
      version: VERSION,
      key: next.key,
      items: next.items,
      roots: next.roots,
      size: next.size,
      builtAt: next.builtAt,
    };
    await fs.promises.writeFile(tmp, JSON.stringify(payload), { mode: 0o600 });
    await fs.promises.chmod(tmp, 0o600).catch(() => undefined);
    await fs.promises.rename(tmp, file);
  } catch {
    // The in-memory index remains usable even when the cache cannot be written.
  }
}

function schedulePersist(): void {
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    persistTimer = null;
    if (cache) void savePersisted(cache);
  }, 800);
}

async function loadPersisted(key: string): Promise<IndexCache | null> {
  try {
    const raw = await fs.promises.readFile(indexFile(), "utf8");
    const data = JSON.parse(raw) as PersistedIndex;
    if (
      data.version !== VERSION ||
      data.key !== key ||
      !Array.isArray(data.items)
    ) {
      return null;
    }

    const roots = getRoots();
    for (const root of roots) {
      const stat = await fs.promises.stat(root);
      if (!stat.isDirectory()) return null;
    }

    const size =
      typeof data.size === "number"
        ? data.size
        : data.items.reduce((sum, item) => sum + item.size, 0);
    const rootInfos =
      Array.isArray(data.roots) && data.roots.length === roots.length
        ? data.roots
        : roots.map((root) => ({
            path: root,
            name: path.basename(root),
            count: data.items.filter((item) => item.root === root).length,
            missing: false,
          }));

    return {
      key,
      items: data.items,
      roots: rootInfos,
      size,
      builtAt: typeof data.builtAt === "number" ? data.builtAt : 0,
    };
  } catch {
    return null;
  }
}

function startBackgroundScan(): Promise<IndexCache> {
  if (building) return building;

  const key = rootsKey();
  const rev = revision;
  scan.running = true;
  scan.found = 0;
  scan.indexed = 0;
  scan.startedAt = Date.now();
  scan.finishedAt = 0;
  scan.error = null;

  const job = build(key)
    .then((next) => {
      if (rev === revision && next.key === rootsKey()) {
        cache = next;
        schedulePersist();
      }
      return next;
    })
    .catch((error: unknown) => {
      scan.error = (error as Error).message;
      throw error;
    });

  building = job;
  void job
    .finally(() => {
      scan.running = false;
      scan.finishedAt = Date.now();
      if (building === job) building = null;
    })
    .catch(() => undefined);

  return job;
}

export async function ensureIndexLoaded(): Promise<void> {
  const currentKey = rootsKey();
  if (cache && cache.key !== currentKey) {
    cache = null;
    loaded = false;
  }
  if (loaded) return;
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    if (!cache) {
      const persisted = await loadPersisted(rootsKey());
      if (persisted) cache = persisted;
    }
    loaded = true;

    if (cache) {
      if (TTL > 0 && Date.now() - cache.builtAt > TTL) startBackgroundScan();
    } else {
      startBackgroundScan();
    }
  })().finally(() => {
    loadPromise = null;
  });

  return loadPromise;
}

export function getIndexIfReady(): IndexCache | null {
  if (!cache || cache.key !== rootsKey()) return null;
  return cache;
}

let folderGroupCache:
  | {
      items: MediaItem[];
      scope: string | null;
      revision: number;
      sorted: MediaItem[];
    }
  | null = null;

/**
 * Folder-grouped, scope-filtered copy of the index, ordered by group recency.
 * Cached for one scope; invalidated when the index is rebuilt or mutated.
 * Callers must treat the result as read-only.
 */
export function getFolderGroupedItems(scope: string | null): MediaItem[] {
  if (!cache) return [];
  if (
    folderGroupCache &&
    folderGroupCache.items === cache.items &&
    folderGroupCache.scope === scope &&
    folderGroupCache.revision === revision
  ) {
    return folderGroupCache.sorted;
  }

  const sorted = decorateFolderGroups(cache.items, scope);
  folderGroupCache = { items: cache.items, scope, revision, sorted };
  return sorted;
}

export function ensureScanStarted(): void {
  if (cache && cache.key !== rootsKey()) {
    cache = null;
    loaded = false;
  }
  if (!cache && !building) {
    void startBackgroundScan().catch(() => undefined);
  }
}

export function refreshInBackground(): void {
  if (!cache || cache.key !== rootsKey()) {
    ensureScanStarted();
    return;
  }
  if (!building) {
    void startBackgroundScan().catch(() => undefined);
  }
}

export function getScanState(): ScanState {
  return { ...scan };
}

export async function configuredRoots(): Promise<RootInfo[]> {
  const roots = getRoots();
  return Promise.all(
    roots.map(async (root) => {
      let missing = false;
      try {
        const stat = await fs.promises.stat(root);
        missing = !stat.isDirectory();
      } catch {
        missing = true;
      }
      return {
        path: root,
        name: path.basename(root),
        count: cache?.roots.find((entry) => entry.path === root)?.count ?? 0,
        missing,
      };
    }),
  );
}

export async function getIndex(force = false): Promise<IndexCache> {
  await ensureIndexLoaded();
  if (!force && cache) return cache;
  if (building) return building;
  return startBackgroundScan();
}

export async function refreshIndex(): Promise<IndexCache> {
  await ensureIndexLoaded();
  if (building) return building;
  return startBackgroundScan();
}

export function removeFromIndex(file: string): void {
  revision += 1;
  if (!cache) return;
  const removed = cache.items.find((item) => item.path === file);
  if (!removed) return;
  cache.items = cache.items.filter((item) => item.path !== file);
  cache.size = Math.max(0, cache.size - removed.size);
  const root = cache.roots.find((entry) => entry.path === removed.root);
  if (root) root.count = Math.max(0, root.count - 1);
  schedulePersist();
}

export async function addToIndex(file: string): Promise<void> {
  if (!cache) return;
  if (cache.items.some((item) => item.path === file)) return;
  const root = cache.roots.find(
    (entry) => file === entry.path || file.startsWith(entry.path + path.sep),
  );
  if (!root) return;

  const item = await toItem(root.path, file);
  if (!item) return;
  revision += 1;
  cache.items.push(item);
  cache.items.sort(
    (a, b) => b.ts - a.ts || b.mtime - a.mtime || a.path.localeCompare(b.path),
  );
  cache.size += item.size;
  root.count += 1;
  schedulePersist();
}

export function invalidateIndex(): void {
  revision += 1;
  cache = null;
}
