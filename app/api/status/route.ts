import {
  configuredRoots,
  ensureIndexLoaded,
  ensureScanStarted,
  getIndexIfReady,
  getScanState,
} from "@/lib/index";
import { requireApiAuth } from "@/lib/guards";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const unauthorized = requireApiAuth(request);
  if (unauthorized) return unauthorized;

  await ensureIndexLoaded();
  const index = getIndexIfReady();
  ensureScanStarted();
  const scanState = getScanState();
  const roots = index ? index.roots : await configuredRoots();

  // The TLS gateway injects these after validating the Host header. Never
  // derive the displayed address from the client-supplied Host in production.
  const origin = request.headers.get("x-glimpse-origin") || "";
  const network = request.headers.get("x-glimpse-network") || "";
  const host = request.headers.get("host") || "";
  let urls: string[] = [];
  if (origin) {
    urls = [origin];
  } else if (process.env.NODE_ENV !== "production" && host) {
    // Development only; production always goes through the TLS gateway.
    urls = [`http://${host}`];
  }

  return Response.json(
    {
      total: index?.items.length ?? 0,
      size: index?.size ?? 0,
      roots,
      urls,
      origin,
      network,
      scannedAt: index?.builtAt ?? 0,
      scanning: scanState.running,
      scanFound: scanState.found,
      scanIndexed: scanState.indexed,
      scanError: scanState.error,
    },
    { headers: { "cache-control": "no-store" } },
  );
}
