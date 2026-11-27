export type MediaKind = "image" | "video";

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
  scannedAt: number;
  cacheDir: string;
  scanning?: boolean;
  scanFound?: number;
  scanIndexed?: number;
  scanError?: string | null;
}
