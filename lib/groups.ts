import path from "node:path";
import type { MediaGroup, MediaItem } from "./types";

const SEP = path.sep;
const HERE_LABEL = "本目录";

/**
 * Files are grouped by the direct child folder of the current scope:
 * the selected folder when one is active, otherwise each file's scan root.
 * Files sitting directly in the scope form one extra "本目录" group.
 *
 * Returns a new array of shallow-copied items decorated with `group`, filtered
 * to the scope and ordered by group recency, then by time inside a group. The
 * input (the shared scan index) is never mutated.
 */
export function decorateFolderGroups(
  items: MediaItem[],
  scopePath: string | null,
): MediaItem[] {
  const scopePrefix = scopePath ? scopePath + SEP : null;
  const latest = new Map<string, number>();
  const decorated: MediaItem[] = [];

  for (const item of items) {
    const scope = scopePath ?? item.root;
    let rest: string;
    if (scopePrefix) {
      if (!item.path.startsWith(scopePrefix)) continue;
      rest = item.path.slice(scopePrefix.length);
    } else {
      rest = item.rel;
    }

    const cut = rest.indexOf(SEP);
    const group: MediaGroup =
      cut > 0
        ? {
            key: scope + SEP + rest.slice(0, cut),
            name: rest.slice(0, cut),
            path: scope + SEP + rest.slice(0, cut),
          }
        : { key: scope, name: HERE_LABEL, path: null };

    const seen = latest.get(group.key);
    if (seen === undefined || item.ts > seen) latest.set(group.key, item.ts);
    decorated.push({ ...item, group });
  }

  decorated.sort((a, b) => {
    const ga = a.group as MediaGroup;
    const gb = b.group as MediaGroup;
    return (
      (latest.get(gb.key) as number) - (latest.get(ga.key) as number) ||
      ga.name.localeCompare(gb.name, "zh-Hans-CN") ||
      ga.key.localeCompare(gb.key) ||
      b.ts - a.ts ||
      b.mtime - a.mtime ||
      a.path.localeCompare(b.path)
    );
  });

  return decorated;
}
