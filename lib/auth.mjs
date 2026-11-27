import crypto from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(crypto.scrypt);

export const SCRYPT_N = 32768;
export const SCRYPT_R = 8;
export const SCRYPT_P = 1;
const KEY_LENGTH = 32;
const MAX_MEM = 128 * 1024 * 1024;

/**
 * Stored format: scrypt:N:r:p:<salt base64url>:<hash base64url>
 * Colons are deliberate: @next/env runs dotenv-expand, which would treat
 * "$32768$..." as variable references and truncate a dollar-separated hash.
 */
export async function hashPassword(password, options = {}) {
  const N = options.N || SCRYPT_N;
  const r = options.r || SCRYPT_R;
  const p = options.p || SCRYPT_P;
  const salt = crypto.randomBytes(16);
  const derived = await scrypt(password, salt, KEY_LENGTH, {
    N,
    r,
    p,
    maxmem: MAX_MEM,
  });
  return [
    "scrypt",
    N,
    r,
    p,
    salt.toString("base64url"),
    derived.toString("base64url"),
  ].join(":");
}

export async function verifyPassword(password, stored) {
  if (typeof password !== "string" || typeof stored !== "string") return false;
  const parts = stored.split(":");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;

  const N = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  if (!Number.isInteger(N) || !Number.isInteger(r) || !Number.isInteger(p)) {
    return false;
  }
  if (N < 1024 || N > 1 << 20 || r < 1 || r > 32 || p < 1 || p > 16) {
    return false;
  }

  let salt;
  let expected;
  try {
    salt = Buffer.from(parts[4], "base64url");
    expected = Buffer.from(parts[5], "base64url");
  } catch {
    return false;
  }
  if (!salt.length || expected.length < 16 || expected.length > 128) {
    return false;
  }

  let derived;
  try {
    derived = await scrypt(password, salt, expected.length, {
      N,
      r,
      p,
      maxmem: MAX_MEM,
    });
  } catch {
    return false;
  }
  return (
    derived.length === expected.length &&
    crypto.timingSafeEqual(derived, expected)
  );
}

/** Small in-memory limiter; the gateway is a single process. */
export class RateLimiter {
  constructor({ max = 5, windowMs = 15 * 60 * 1000, now = Date.now } = {}) {
    this.max = max;
    this.windowMs = windowMs;
    this.now = now;
    this.entries = new Map();
  }

  prune() {
    const cutoff = this.now() - this.windowMs;
    for (const [key, entry] of this.entries) {
      if (entry.blockedUntil <= cutoff && entry.lastFailure <= cutoff) {
        this.entries.delete(key);
      }
    }
  }

  #entry(key) {
    let entry = this.entries.get(key);
    if (!entry) {
      entry = { failures: 0, windowStart: this.now(), lastFailure: 0, blockedUntil: 0 };
      this.entries.set(key, entry);
    }
    return entry;
  }

  check(key) {
    const entry = this.entries.get(key);
    if (!entry) return { allowed: true, retryAfterMs: 0 };
    const now = this.now();
    if (entry.blockedUntil > now) {
      return { allowed: false, retryAfterMs: entry.blockedUntil - now };
    }
    return { allowed: true, retryAfterMs: 0 };
  }

  fail(key) {
    const now = this.now();
    const entry = this.#entry(key);
    if (now - entry.windowStart > this.windowMs) {
      entry.failures = 0;
      entry.windowStart = now;
    }
    entry.failures += 1;
    entry.lastFailure = now;
    if (entry.failures >= this.max) {
      entry.blockedUntil = now + this.windowMs;
      entry.failures = 0;
      entry.windowStart = now;
    }
    return this.check(key);
  }

  reset(key) {
    this.entries.delete(key);
  }
}
