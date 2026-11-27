import os from "node:os";
import {
  configuredRoots,
  ensureIndexLoaded,
  ensureScanStarted,
  getIndexIfReady,
  getScanState,
} from "@/lib/index";
import { cacheDir } from "@/lib/roots";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  await ensureIndexLoaded();
  const index = getIndexIfReady();
  ensureScanStarted();
  const scanState = getScanState();
  const roots = index ? index.roots : await configuredRoots();
  const host = request.headers.get("host") || "localhost:3000";
  const port = host.includes(":") ? host.split(":").pop() : "3000";
  const urls: string[] = [];
  for (const group of Object.values(os.networkInterfaces())) {
    for (const net of group || []) {
      if (net.family === "IPv4" && !net.internal) {
        urls.push(`http://${net.address}:${port}`);
      }
    }
  }

  return Response.json(
    {
      total: index?.items.length ?? 0,
      size: index?.size ?? 0,
      roots,
      urls,
      scannedAt: index?.builtAt ?? 0,
      cacheDir: cacheDir(),
      scanning: scanState.running,
      scanFound: scanState.found,
      scanIndexed: scanState.indexed,
      scanError: scanState.error,
    },
    { headers: { "cache-control": "no-store" } },
  );
}
