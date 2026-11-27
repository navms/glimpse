import { parseCookies, SESSION_COOKIE, verifySession } from "./session.mjs";

const IS_DEV = process.env.NODE_ENV !== "production";

/**
 * Defense-in-depth auth for route handlers.
 *
 * The TLS gateway (server.mjs) is the primary boundary and already verifies the
 * session. This second check protects the data if Next is ever reached
 * directly (for example `next start`, or a future binding mistake). Local
 * development on 127.0.0.1 stays login-free.
 */
export function requireApiAuth(request: Request): Response | null {
  if (IS_DEV) return null;

  const secret = process.env.GLIMPSE_SESSION_SECRET || "";
  if (secret.length < 32) {
    return Response.json(
      { error: "服务端未配置会话密钥" },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }

  const cookies = parseCookies(request.headers.get("cookie") || "");
  const session = verifySession(secret, cookies[SESSION_COOKIE]);
  if (!session) {
    return Response.json(
      { error: "未登录" },
      { status: 401, headers: { "cache-control": "no-store" } },
    );
  }
  return null;
}
