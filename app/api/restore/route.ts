import fs from "node:fs";
import path from "node:path";
import { addToIndex } from "@/lib/index";
import { safeResolve } from "@/lib/paths";
import { trashDir } from "@/lib/roots";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let body: { trashedPath?: string; originalPath?: string } | null = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }

  const trashed = (body?.trashedPath || "").trim();
  const original = safeResolve((body?.originalPath || "").trim());
  const trash = trashDir();

  if (!trashed || !trashed.startsWith(trash + path.sep)) {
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
