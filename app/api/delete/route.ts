import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { requireApiAuth } from "@/lib/guards";
import { removeFromIndex } from "@/lib/index";
import { isSupported, statFile } from "@/lib/paths";
import { trashDir } from "@/lib/roots";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function freeName(dir: string, base: string): Promise<string> {
  const ext = path.extname(base);
  const stem = base.slice(0, base.length - ext.length);
  let candidate = path.join(dir, base);
  let index = 2;
  while (true) {
    try {
      await fs.promises.access(candidate);
      candidate = path.join(dir, `${stem} ${index}${ext}`);
      index += 1;
    } catch {
      return candidate;
    }
  }
}

function finderDelete(file: string): Promise<void> {
  return new Promise((resolve, reject) => {
    execFile(
      "osascript",
      [
        "-e",
        'on run argv',
        "-e",
        'tell application "Finder" to delete POSIX file (item 1 of argv)',
        "-e",
        "end run",
        file,
      ],
      (error) => (error ? reject(error) : resolve()),
    );
  });
}

export async function POST(request: Request) {
  const unauthorized = requireApiAuth(request);
  if (unauthorized) return unauthorized;

  let body: { path?: string } | null = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }

  const found = await statFile(body?.path || "");
  if (!found || !isSupported(found.realPath)) {
    return Response.json({ error: "找不到这个文件" }, { status: 404 });
  }
  try {
    const info = await fs.promises.lstat(found.path);
    if (info.isSymbolicLink()) {
      return Response.json({ error: "找不到这个文件" }, { status: 404 });
    }
  } catch {
    return Response.json({ error: "找不到这个文件" }, { status: 404 });
  }

  const dir = trashDir();
  await fs.promises.mkdir(dir, { recursive: true });
  const target = await freeName(dir, path.basename(found.path));

  try {
    await fs.promises.rename(found.path, target);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "EXDEV") {
      await finderDelete(found.path);
      removeFromIndex(found.path);
      return Response.json({
        ok: true,
        trashedPath: null,
        originalPath: found.path,
        via: "finder",
      });
    }
    return Response.json(
      { error: `无法移入废纸篓：${(error as Error).message}` },
      { status: 500 },
    );
  }

  removeFromIndex(found.path);
  return Response.json({
    ok: true,
    trashedPath: target,
    originalPath: found.path,
  });
}
