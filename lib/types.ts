export type MediaKind = "image" | "video";

export interface MediaGroup {
  /** Stable key for the group (the folder's absolute path, or the scope). */
  key: string;
  /** Display name: the child folder name, or "本目录" for loose files. */
  name: string;
  /** Folder to drill into; null for files sitting directly in the scope. */
  path: string | null;
}

export interface MediaItem {
  id: string;
  path: string;
  root: string;
  rel: string;
  name: string;
  ext: string;
  kind: MediaKind;
  mtime: number;
  ts: number;
  date: string;
  size: number;
  /**
   * Present only in /api/library responses when group=folder; computed per
   * request and never persisted in the scan index.
   */
  group?: MediaGroup;
}

export interface RootInfo {
  path: string;
  name: string;
  count: number;
  missing: boolean;
}

export interface LibraryResponse {
  total: number;
  offset: number;
  hasMore: boolean;
  items: MediaItem[];
  roots: RootInfo[];
  scanning?: boolean;
  scanFound?: number;
  scanIndexed?: number;
  scanError?: string | null;
}

export interface FolderNode {
  path: string;
  name: string;
  count: number;
}

export interface FoldersResponse {
  path: string | null;
  nodes: FolderNode[];
  ancestors: FolderNode[];
  parent: string | null;
  directCount: number;
  total: number;
  scanning?: boolean;
  scanFound?: number;
  scanIndexed?: number;
}

export interface StatusResponse {
  total: number;
  size: number;
  roots: RootInfo[];
  urls: string[];
  /** Trusted origin injected by the TLS gateway (https://host:port). */
  origin?: string;
  /** Name of the matched trusted network, e.g. "home" or "hotspot". */
  network?: string;
  scannedAt: number;
  scanning?: boolean;
  scanFound?: number;
  scanIndexed?: number;
  scanError?: string | null;
}
