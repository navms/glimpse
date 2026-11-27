import { execFile, execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const CACHE_TTL_MS = 30_000;
const PROBE_TIMEOUT_MS = 1_500;

const ROUTE = "/sbin/route";
const NETSTAT = "/usr/sbin/netstat";
const IPCONFIG = "/usr/sbin/ipconfig";
const ARP = "/usr/sbin/arp";
const PING = "/sbin/ping";

const probeCache = new Map();
const mismatchCache = new Map();
let trustedCache = { file: null, mtimeMs: -1, networks: [] };

export function defaultNetworksFile() {
  return (
    process.env.GLIMPSE_NETWORKS_FILE ||
    path.join(os.homedir(), "Library", "Application Support", "Glimpse", "networks.json")
  );
}

export function clearCache() {
  probeCache.clear();
  mismatchCache.clear();
}

export function normalizeIp(input) {
  if (!input || typeof input !== "string") return "";
  let value = input.trim();
  if (value.startsWith("::ffff:")) value = value.slice(7);
  const zone = value.indexOf("%");
  if (zone >= 0) value = value.slice(0, zone);
  return value;
}

export function isIPlaceholder(input) {
  return !input;
}

export function isLoopback(address) {
  const ip = normalizeIp(address);
  if (!ip) return false;
  if (ip === "::1" || ip === "0:0:0:0:0:0:0:1") return true;
  return /^127\./.test(ip);
}

export function isIPv4(address) {
  return /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.test(
    normalizeIp(address),
  );
}

export function ipv4ToInt(address) {
  const parts = normalizeIp(address).split(".");
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    const n = Number(part);
    if (!Number.isInteger(n) || n < 0 || n > 255) return null;
    value = (value << 8) | n;
  }
  return value >>> 0;
}

export function intToIPv4(value) {
  return [24, 16, 8, 0]
    .map((shift) => (value >>> shift) & 0xff)
    .join(".");
}

export function isPrivateIPv4(address) {
  const value = ipv4ToInt(address);
  if (value === null) return false;
  const a = value >>> 24;
  const b = (value >>> 16) & 0xff;
  if (a === 10) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  return false;
}

export function inSubnet(address, base, netmask) {
  const ip = ipv4ToInt(address);
  const net = ipv4ToInt(base);
  const mask = ipv4ToInt(netmask);
  if (ip === null || net === null || mask === null) return false;
  return (ip & mask) >>> 0 === (net & mask) >>> 0;
}

export function subnetOf(address, netmask) {
  const ip = ipv4ToInt(address);
  const mask = ipv4ToInt(netmask);
  if (ip === null || mask === null) return "";
  return `${intToIPv4((ip & mask) >>> 0)}/${maskToPrefix(mask)}`;
}

function maskToPrefix(mask) {
  let value = mask >>> 0;
  let bits = 0;
  while (value) {
    bits += value & 1;
    value >>>= 1;
  }
  return bits;
}

export function listIpv4Interfaces() {
  const out = [];
  for (const [name, entries] of Object.entries(os.networkInterfaces())) {
    for (const entry of entries || []) {
      const family = entry.family;
      if (family !== "IPv4" && family !== 4) continue;
      if (!entry.address || !entry.netmask) continue;
      out.push({
        iface: name,
        address: entry.address,
        netmask: entry.netmask,
        internal: Boolean(entry.internal),
      });
    }
  }
  return out;
}

export function findInterfaceByAddress(address) {
  const ip = normalizeIp(address);
  return listIpv4Interfaces().find((entry) => entry.address === ip) || null;
}

export function defaultRouteInterface() {
  try {
    const output = execFileSync(ROUTE, ["-n", "get", "default"], {
      encoding: "utf8",
      timeout: PROBE_TIMEOUT_MS,
    });
    const match = /^\s*interface:\s*(\S+)/m.exec(output);
    if (match) return match[1];
  } catch {
    // fall through
  }
  const entry = listIpv4Interfaces().find(
    (item) => !item.internal && isPrivateIPv4(item.address),
  );
  return entry?.iface || null;
}

function execText(command, args, timeout = PROBE_TIMEOUT_MS) {
  return new Promise((resolve) => {
    execFile(
      command,
      args,
      { timeout, maxBuffer: 64 * 1024 },
      (error, stdout, stderr) => {
        resolve(`${stdout || ""}${stderr || ""}`);
      },
    );
  });
}

async function gatewayFor(iface) {
  const route = await execText(ROUTE, [
    "-n",
    "get",
    "-ifscope",
    iface,
    "default",
  ]);
  let match = /^\s*gateway:\s*([0-9.]+)/m.exec(route);
  if (match && isIPv4(match[1])) return match[1];

  const netstat = await execText(NETSTAT, ["-rn", "-f", "inet"]);
  for (const line of netstat.split("\n")) {
    const columns = line.trim().split(/\s+/);
    if (columns[0] === "default" && columns.includes(iface)) {
      const candidate = columns[1];
      if (isIPv4(candidate) && !candidate.startsWith("link#")) {
        return candidate;
      }
    }
  }

  const summary = await execText(IPCONFIG, ["getsummary", iface]);
  match = /^\s*Router\s*:\s*([0-9.]+)/m.exec(summary);
  if (match && isIPv4(match[1])) return match[1];

  return null;
}

async function arpMac(address) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const output = await execText(ARP, ["-n", address]);
    // macOS can print one-digit octets, e.g. 68:7a:64:fb:97:d.
    const match = /at\s+([0-9a-f]{1,2}(?::[0-9a-f]{1,2}){5})\b/i.exec(output);
    if (match) {
      return match[1]
        .split(":")
        .map((part) => part.padStart(2, "0"))
        .join(":")
        .toLowerCase();
    }
    if (attempt === 0) {
      await execText(PING, ["-c", "1", "-W", "300", address]);
    }
  }
  return null;
}

async function probeUncached(iface) {
  const entry = listIpv4Interfaces().find((item) => item.iface === iface);
  if (!entry) return null;

  const gatewayIp = await gatewayFor(iface);
  const gatewayMac = gatewayIp ? await arpMac(gatewayIp) : null;

  return {
    iface,
    address: entry.address,
    netmask: entry.netmask,
    subnet: subnetOf(entry.address, entry.netmask),
    gatewayIp,
    gatewayMac,
  };
}

export async function probeInterface(iface, options = {}) {
  const force = Boolean(options.force);
  const now = Date.now();
  const hit = probeCache.get(iface);
  if (!force && hit && now - hit.at < CACHE_TTL_MS) return hit.probe;
  const probe = await probeUncached(iface);
  probeCache.set(iface, { at: now, probe });
  return probe;
}

export function describeProbe(probe) {
  if (!probe) return "无法探测当前接口";
  return [
    `接口: ${probe.iface}`,
    `本机地址: ${probe.address}/${probe.netmask} (${probe.subnet})`,
    `网关: ${probe.gatewayIp || "未知"}`,
    `网关 MAC: ${probe.gatewayMac || "未知"}`,
  ].join("\n");
}

function validNetwork(entry) {
  return Boolean(
    entry &&
      typeof entry.name === "string" &&
      entry.name.trim() &&
      typeof entry.interface === "string" &&
      entry.interface.trim() &&
      isIPv4(entry.gatewayIp),
  );
}

export async function loadTrustedNetworks(file = defaultNetworksFile()) {
  let stat;
  try {
    stat = await fs.promises.stat(file);
  } catch {
    return [];
  }
  if (trustedCache.file === file && trustedCache.mtimeMs === stat.mtimeMs) {
    return trustedCache.networks;
  }
  try {
    const raw = await fs.promises.readFile(file, "utf8");
    const data = JSON.parse(raw);
    const networks = Array.isArray(data?.networks)
      ? data.networks.filter(validNetwork)
      : [];
    trustedCache = { file, mtimeMs: stat.mtimeMs, networks };
    return networks;
  } catch {
    return [];
  }
}

export function matchNetwork(probe, networks) {
  if (!probe) return null;
  for (const network of networks) {
    if (network.interface !== probe.iface) continue;
    if (network.gatewayIp !== probe.gatewayIp) continue;
    const requireMac =
      network.requireMac !== false && Boolean(network.gatewayMac);
    if (requireMac) {
      if (!probe.gatewayMac) continue;
      if (network.gatewayMac.toLowerCase() !== probe.gatewayMac.toLowerCase()) {
        continue;
      }
    }
    return network;
  }
  return null;
}

function deny(reason, details = {}) {
  return { ok: false, reason, ...details };
}

/**
 * Fail-closed network gate.
 * Loopback is allowed through (it still needs a login); every other client must
 * arrive on a trusted interface/subnet and match a learned network fingerprint.
 */
export async function evaluate({
  remoteAddress,
  localAddress,
  networksFile = defaultNetworksFile(),
}) {
  const remote = normalizeIp(remoteAddress);
  const local = normalizeIp(localAddress);

  if (isLoopback(remote)) {
    return { ok: true, reason: "loopback", iface: null, network: null, remote, local };
  }
  if (!isIPv4(remote)) {
    return deny("not-ipv4", { remote, local });
  }
  if (!isPrivateIPv4(remote)) {
    return deny("not-private", { remote, local });
  }

  const ifaceEntry = findInterfaceByAddress(local);
  if (!ifaceEntry) {
    return deny("unknown-interface", { remote, local });
  }

  let probe = await probeInterface(ifaceEntry.iface);
  if (!probe) {
    return deny("probe-failed", { remote, local });
  }
  if (!inSubnet(remote, probe.address, probe.netmask)) {
    return deny("client-outside-subnet", { remote, local, probe });
  }

  const trusted = await loadTrustedNetworks(networksFile);
  let match = matchNetwork(probe, trusted);
  if (!match) {
    const lastMismatch = mismatchCache.get(ifaceEntry.iface) || 0;
    if (Date.now() - lastMismatch > 10_000) {
      probe = await probeInterface(ifaceEntry.iface, { force: true });
      match = matchNetwork(probe, trusted);
      if (!match) mismatchCache.set(ifaceEntry.iface, Date.now());
    }
  }
  if (!match) {
    return deny("untrusted-network", { remote, local, probe });
  }
  mismatchCache.delete(ifaceEntry.iface);

  return {
    ok: true,
    reason: "trusted",
    iface: probe.iface,
    network: match.name,
    remote,
    local,
    probe,
  };
}
