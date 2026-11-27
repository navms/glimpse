import fs from "node:fs";
import path from "node:path";
import { requireApiAuth } from "@/lib/guards";
import { addToIndex } from "@/lib/index";
import { safeResolveForWrite } from "@/lib/paths";
import { trashDir } from "@/lib/roots";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const unauthorized = requireApiAuth(request);
  if (unauthorized) return unauthorized;

  let body: { trashedPath?: string; originalPath?: string } | null = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }

  const trashedInput = (body?.trashedPath || "").trim();
  const original = await safeResolveForWrite((body?.originalPath || "").trim());
  const trash = path.resolve(trashDir());

  // Only a regular file that is a *direct* child of ~/.Trash may be restored.
  // Resolving the path first blocks "~/.Trash/../secret" style traversal, and
  // realpath keeps a symlink inside the trash from escaping it.
  let trashed: string | null = null;
  if (trashedInput) {
    const resolved = path.resolve(trashedInput);
    if (path.dirname(resolved) === trash) {
      try {
        const info = await fs.promises.lstat(resolved);
        if (!info.isSymbolicLink() && info.isFile()) {
          const real = await fs.promises.realpath(resolved);
          const realTrash = await fs.promises.realpath(trash);
          if (path.dirname(real) === realTrash) trashed = real;
        }
      } catch {
        // not a regular file inside the trash
      }
    }
  }

  if (!trashed) {
    return Response.json({ error: "无法撤销这次删除" }, { status: 400 });
  }
  if (!original) {
    return Response.json({ error: "原路径不在媒体根目录内" }, { status: 400 });
  }

  try {
    await fs.promises.access(trashed);
  } catch {
    return Response.json({ error: "废纸篓里已找不到这个文件" }, { status: 404 });
  }
  try {
    await fs.promises.access(original);
    return Response.json({ error: "原位置已有同名文件" }, { status: 409 });
  } catch {
    // expected: original must not exist
  }

  try {
    await fs.promises.mkdir(path.dirname(original), { recursive: true });
    await fs.promises.rename(trashed, original);
  } catch (error) {
    return Response.json(
      { error: `撤销失败：${(error as Error).message}` },
      { status: 500 },
    );
  }

  await addToIndex(original);
  return Response.json({ ok: true, path: original });
}
