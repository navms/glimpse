import { execFileSync } from "node:child_process";
import fs from "node:fs";
import https from "node:https";
import os from "node:os";
import path from "node:path";

import nextEnv from "@next/env";
import next from "next";

import {
  evaluate,
  inSubnet,
  isIPv4,
  isLoopback,
  isPrivateIPv4,
  normalizeIp,
} from "./lib/netgate.mjs";
import {
  SESSION_COOKIE,
  SESSION_TTL_MS,
  parseCookies,
  serializeCookie,
  signSession,
  verifySession,
} from "./lib/session.mjs";
import { RateLimiter, verifyPassword } from "./lib/auth.mjs";

const DEV = process.env.NODE_ENV !== "production";
const SESSION_RENEW_BEFORE_MS = 7 * 24 * 60 * 60 * 1000;

const SECURITY_HEADERS = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "x-frame-options": "DENY",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
  "content-security-policy":
    "default-src 'self'; img-src 'self' data:; media-src 'self'; " +
    "style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; " +
    "connect-src 'self'; font-src 'self'; frame-ancestors 'none'; " +
    "base-uri 'none'; object-src 'none'; form-action 'self'",
};

function log(message) {
  console.log(`[glimpse-gateway] ${new Date().toISOString()} ${message}`);
}

function applySecurityHeaders(res) {
  if (res.headersSent) return;
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    res.setHeader(name, value);
  }
}

function sendHtml(res, status, html, extra = {}) {
  applySecurityHeaders(res);
  res.statusCode = status;
  res.setHeader("content-type", "text/html; charset=utf-8");
  res.setHeader("cache-control", "no-store");
  for (const [name, value] of Object.entries(extra)) res.setHeader(name, value);
  res.end(html);
}

function sendText(res, status, text, extra = {}) {
  applySecurityHeaders(res);
  res.statusCode = status;
  res.setHeader("content-type", "text/plain; charset=utf-8");
  res.setHeader("cache-control", "no-store");
  for (const [name, value] of Object.entries(extra)) res.setHeader(name, value);
  res.end(text);
}

function sendJson(res, status, data, extra = {}) {
  applySecurityHeaders(res);
  res.statusCode = status;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "no-store");
  for (const [name, value] of Object.entries(extra)) res.setHeader(name, value);
  res.end(JSON.stringify(data));
}

function redirect(res, location) {
  applySecurityHeaders(res);
  res.statusCode = 302;
  res.setHeader("location", location);
  res.setHeader("cache-control", "no-store");
  res.end();
}

function sendGateDenied(res) {
  sendHtml(
    res,
    403,
    `<!doctype html><html lang="zh-CN"><meta charset="utf-8">` +
      `<meta name="viewport" content="width=device-width,initial-scale=1">` +
      `<title>Glimpse · 网络受限</title>` +
      `<body style="margin:0;background:#0b0b0c;color:#f2efe9;` +
      `font:15px/1.6 -apple-system,'PingFang SC','Hiragino Sans GB',sans-serif;` +
      `display:flex;min-height:100vh;align-items:center;justify-content:center;padding:24px">` +
      `<div style="max-width:480px">` +
      `<h1 style="font-size:18px;margin:0 0 12px">这个网络不在信任列表</h1>` +
      `<p style="color:#cfc7b8;margin:0 0 10px">Glimpse 只在你信任的家里 WiFi 或手机热点下可用。</p>` +
      `<p style="color:#8b8781;margin:0">如果这是家里 WiFi：在 Mac 的 Glimpse 目录运行 ` +
      `<code style="color:#f2efe9">./scripts/trust-network.sh home</code> 后重试；` +
      `热点则用 <code style="color:#f2efe9">./scripts/trust-network.sh hotspot</code>。</p>` +
      `</div></body></html>`,
  );
}

function readJson(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0;
    let tooLarge = false;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > limit) {
        tooLarge = true;
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (tooLarge) {
        reject(Object.assign(new Error("too large"), { status: 413 }));
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"));
      } catch {
        reject(Object.assign(new Error("bad json"), { status: 400 }));
      }
    });
    req.on("error", (error) => {
      reject(Object.assign(error, { status: 400 }));
    });
  });
}

function sameOrigin(req) {
  const site = req.headers["sec-fetch-site"];
  if (site && site !== "same-origin" && site !== "none") return false;
  const origin = req.headers.origin;
  if (!origin) {
    // A browser mutation always carries Origin or Sec-Fetch-Site. If both are
    // absent, fail closed instead of trusting an unidentifiable client.
    return Boolean(site);
  }
  let parsed;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:") return false;
  return parsed.host.toLowerCase() === String(req.headers.host || "").toLowerCase();
}

function parseHostHeader(header, port) {
  const value = String(header || "").trim();
  if (!value || value.startsWith("[")) return null;
  const parts = value.split(":");
  if (parts.length > 2) return null;
  const name = parts[0].toLowerCase();
  if (!name) return null;
  if (parts.length === 2 && parts[1] !== String(port)) return null;
  return name;
}

function hostAllowed(name, gate, context) {
  if (!name) return false;
  if (
    name === context.hostname ||
    name === "localhost" ||
    name === "127.0.0.1"
  ) {
    return true;
  }
  if (!isIPv4(name) || !isPrivateIPv4(name)) return false;
  if (gate.reason === "loopback") return true;
  return gate.probe
    ? inSubnet(name, gate.probe.address, gate.probe.netmask)
    : false;
}

function isPublicPath(pathname) {
  if (pathname === "/login" || pathname === "/login/") return true;
  if (pathname === "/favicon.ico" || pathname === "/icon.svg") return true;
  if (pathname.startsWith("/_next/static/")) return true;
  return false;
}

async function handleLogin(req, res, context) {
  if (req.method !== "POST") {
    return sendText(res, 405, "Method Not Allowed", { allow: "POST" });
  }
  const contentType = String(req.headers["content-type"] || "").toLowerCase();
  if (!contentType.startsWith("application/json")) {
    return sendJson(res, 415, { error: "需要 JSON 请求" });
  }
  if (!context.passwordHash) {
    return sendJson(res, 503, { error: "服务端尚未设置密码" });
  }

  const limited = context.limiter.check(context.remote);
  if (!limited.allowed) {
    const retry = Math.max(1, Math.ceil(limited.retryAfterMs / 1000));
    return sendJson(
      res,
      429,
      { error: `尝试过于频繁，请 ${retry} 秒后再试` },
      { "retry-after": String(retry) },
    );
  }

  let body;
  try {
    body = await readJson(req, 4096);
  } catch (error) {
    return sendJson(res, error.status || 400, {
      error: error.status === 413 ? "请求过大" : "请求格式错误",
    });
  }

  const password = typeof body?.password === "string" ? body.password : "";
  const valid =
    password.length > 0 &&
    password.length <= 1024 &&
    (await verifyPassword(password, context.passwordHash));

  if (!valid) {
    const after = context.limiter.fail(context.remote);
    const retry = after.allowed
      ? 0
      : Math.max(1, Math.ceil(after.retryAfterMs / 1000));
    log(`login failed from ${context.remote || "?"}`);
    return sendJson(
      res,
      401,
      { error: "密码不正确" },
      retry ? { "retry-after": String(retry) } : {},
    );
  }

  context.limiter.reset(context.remote);
  const value = signSession(context.secret);
  log(`login ok from ${context.remote || "?"}`);
  return sendJson(
    res,
    200,
    { ok: true },
    {
      "set-cookie": serializeCookie(SESSION_COOKIE, value, {
        maxAge: SESSION_TTL_MS,
      }),
    },
  );
}

function handleLogout(req, res) {
  if (req.method !== "POST") {
    return sendText(res, 405, "Method Not Allowed", { allow: "POST" });
  }
  return sendJson(
    res,
    200,
    { ok: true },
    {
      "set-cookie": serializeCookie(SESSION_COOKIE, "", { maxAge: 0 }),
    },
  );
}

async function handleRequest(req, res, context) {
  for (const key of Object.keys(req.headers)) {
    if (
      key.startsWith("x-glimpse-") ||
      key === "forwarded" ||
      key === "x-forwarded-for" ||
      key === "x-forwarded-host" ||
      key === "x-forwarded-proto" ||
      key === "x-real-ip"
    ) {
      delete req.headers[key];
    }
  }

  const remote = normalizeIp(req.socket.remoteAddress);
  const local = normalizeIp(req.socket.localAddress);

  let gate;
  try {
    gate = await evaluate({ remoteAddress: remote, localAddress: local });
  } catch (error) {
    log(`gate error: ${error?.message || error}`);
    return sendGateDenied(res);
  }

  if (!gate.ok) {
    log(`gate denied ${remote || "?"} -> ${gate.reason}`);
    return sendGateDenied(res);
  }

  const hostHeader = String(req.headers.host || "");
  const hostName = parseHostHeader(hostHeader, context.port);
  if (!hostAllowed(hostName, gate, context)) {
    log(`bad host "${hostHeader}" from ${remote || "?"}`);
    return sendText(res, 421, "Misdirected Request");
  }

  req.headers["x-glimpse-client-ip"] = remote;
  req.headers["x-glimpse-origin"] = `https://${hostHeader}`;
  req.headers["x-glimpse-network"] = gate.network || "";
  req.headers["x-forwarded-proto"] = "https";
  req.headers["x-forwarded-host"] = hostHeader;

  applySecurityHeaders(res);

  const url = new URL(req.url || "/", `https://${hostHeader}`);
  const pathname = url.pathname;

  if (pathname === "/healthz") {
    if (gate.reason !== "loopback") return sendText(res, 404, "Not Found");
    return sendJson(res, 200, { ok: true });
  }

  const method = req.method || "GET";
  if (method !== "GET" && method !== "HEAD" && method !== "OPTIONS") {
    if (!sameOrigin(req)) {
      log(`cross-origin ${method} ${pathname} from ${remote || "?"}`);
      return sendText(res, 403, "Forbidden");
    }
  }

  if (pathname === "/api/auth/login") {
    return handleLogin(req, res, { ...context, remote });
  }
  if (pathname === "/api/auth/logout") {
    return handleLogout(req, res);
  }

  if (isPublicPath(pathname)) {
    if (pathname === "/login" || pathname === "/login/") {
      res.setHeader("cache-control", "no-store");
    }
    return context.handle(req, res);
  }

  const cookies = parseCookies(req.headers.cookie);
  const session = verifySession(context.secret, cookies[SESSION_COOKIE]);
  if (!session) {
    if (pathname.startsWith("/api/")) {
      return sendJson(res, 401, { error: "未登录" });
    }
    const next = encodeURIComponent(`${pathname}${url.search}`);
    return redirect(res, `/login?next=${next}`);
  }

  if (session.exp - Date.now() < SESSION_RENEW_BEFORE_MS) {
    res.setHeader(
      "set-cookie",
      serializeCookie(SESSION_COOKIE, signSession(context.secret), {
        maxAge: SESSION_TTL_MS,
      }),
    );
  }

  return context.handle(req, res);
}

function bonjourHostname() {
  try {
    const name = execFileSync("/usr/sbin/scutil", ["--get", "LocalHostName"], {
      encoding: "utf8",
      timeout: 1500,
    }).trim();
    if (name) return `${name}.local`;
  } catch {
    // fall through
  }
  return os.hostname();
}

function loadTls(tlsDir) {
  try {
    return {
      key: fs.readFileSync(path.join(tlsDir, "server.key")),
      cert: fs.readFileSync(path.join(tlsDir, "fullchain.pem")),
    };
  } catch {
    throw new Error(
      `找不到 TLS 证书（${tlsDir}）。请先运行 ./scripts/setup-tls.sh`,
    );
  }
}

function buildContext() {
  const port = Number.parseInt(process.env.GLIMPSE_PORT || "3443", 10) || 3443;
  const tlsDir =
    process.env.GLIMPSE_TLS_DIR ||
    path.join(os.homedir(), "Library", "Application Support", "Glimpse", "tls");
  const hostname = (
    process.env.GLIMPSE_HOSTNAME || bonjourHostname()
  ).toLowerCase();
  const secret = process.env.GLIMPSE_SESSION_SECRET || "";
  const passwordHash = process.env.GLIMPSE_PASSWORD_HASH || "";

  if (secret.length < 32) {
    throw new Error(
      "GLIMPSE_SESSION_SECRET 未设置或太短；请先运行 ./scripts/secure-setup.sh",
    );
  }
  if (!passwordHash) {
    throw new Error(
      "GLIMPSE_PASSWORD_HASH 未设置；请先运行 ./scripts/secure-setup.sh",
    );
  }

  const limiter = new RateLimiter({ max: 5, windowMs: 15 * 60 * 1000 });
  setInterval(() => limiter.prune(), 10 * 60 * 1000).unref();

  return {
    port,
    tlsDir,
    hostname,
    secret,
    passwordHash,
    limiter,
    handle: null,
  };
}

async function main() {
  const loadEnvConfig =
    nextEnv.loadEnvConfig || nextEnv.default?.loadEnvConfig;
  if (typeof loadEnvConfig !== "function") {
    throw new Error("无法加载 @next/env 的 loadEnvConfig");
  }
  loadEnvConfig(process.cwd(), DEV);

  const context = buildContext();
  const tls = loadTls(context.tlsDir);

  const app = next({
    dev: DEV,
    hostname: "0.0.0.0",
    port: context.port,
    dir: process.cwd(),
  });
  await app.prepare();
  context.handle = app.getRequestHandler();

  const server = https.createServer(
    { key: tls.key, cert: tls.cert, minVersion: "TLSv1.2" },
    (req, res) => {
      handleRequest(req, res, context).catch((error) => {
        log(`request error: ${error?.message || error}`);
        if (!res.headersSent) {
          sendText(res, 500, "Internal Server Error");
        } else {
          res.end();
        }
      });
    },
  );

  server.on("connection", (socket) => {
    const remote = normalizeIp(socket.remoteAddress || "");
    if (remote && !isLoopback(remote)) {
      log(`tcp connection from ${remote}:${socket.remotePort || "?"}`);
    }
  });

  server.on("tlsClientError", (error, socket) => {
    const remote = normalizeIp(socket?.remoteAddress || "");
    log(`tls error from ${remote || "?"}: ${error?.message || error}`);
  });

  server.on("clientError", (_error, socket) => {
    if (socket.writable) socket.end("HTTP/1.1 400 Bad Request\r\n\r\n");
  });

  server.listen(context.port, "0.0.0.0", () => {
    log(`listening on https://${context.hostname}:${context.port} (IPv4 only)`);
    log(`mode=${DEV ? "development" : "production"}`);
    log(`hostname=${context.hostname}`);
  });

  const shutdown = () => {
    log("shutting down");
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 5000).unref();
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((error) => {
  console.error(`[glimpse-gateway] ${error?.stack || error}`);
  process.exit(1);
});
