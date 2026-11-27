import {
  ensureIndexLoaded,
  getScanState,
  refreshInBackground,
} from "@/lib/index";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  await ensureIndexLoaded();
  refreshInBackground();
  const scanState = getScanState();
  return Response.json({
    ok: true,
    scanning: true,
    scanFound: scanState.found,
    scanIndexed: scanState.indexed,
  });
}
