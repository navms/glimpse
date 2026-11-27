import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import nextEnv from "@next/env";

import {
  defaultNetworksFile,
  defaultRouteInterface,
  describeProbe,
  inSubnet,
  isPrivateIPv4,
  probeInterface,
} from "../lib/netgate.mjs";

const loadEnvConfig = nextEnv.loadEnvConfig || nextEnv.default?.loadEnvConfig;
if (typeof loadEnvConfig === "function") loadEnvConfig(process.cwd(), true);

function bonjourHost() {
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

const args = process.argv.slice(2);
let name = "";
let ifaceArg = "";
let noMac = false;
for (let index = 0; index < args.length; index += 1) {
  const arg = args[index];
  if (arg === "--no-mac") {
    noMac = true;
  } else if (arg === "--interface") {
    ifaceArg = args[index + 1] || "";
    index += 1;
  } else if (arg.startsWith("--interface=")) {
    ifaceArg = arg.slice("--interface=".length);
  } else if (!arg.startsWith("--") && !name) {
    name = arg;
  }
}

if (!name) {
  console.error("用法: ./scripts/trust-network.sh <name> [--interface en0] [--no-mac]");
  console.error(
    "例如: ./scripts/trust-network.sh home   /   ./scripts/trust-network.sh hotspot --no-mac",
  );
  process.exit(2);
}
if (!/^[a-zA-Z0-9._-]{1,32}$/.test(name)) {
  console.error("名字只能包含字母、数字、点、下划线、短横线，最长 32 字符。");
  process.exit(2);
}

const iface =
  ifaceArg || process.env.GLIMPSE_TRUST_IFACE || defaultRouteInterface();
if (!iface) {
  console.error("找不到默认网络接口；请确认 Mac 已连上家里 WiFi 或手机热点。");
  process.exit(1);
}
if (/^(utun|ipsec|ppp)/i.test(iface)) {
  console.error(
    `默认接口是 ${iface}（看起来是 VPN）。请断开 VPN，或用 GLIMPSE_TRUST_IFACE=en0 指定 Wi-Fi 接口。`,
  );
  process.exit(1);
}

const probe = await probeInterface(iface, { force: true });
if (!probe) {
  console.error(`无法探测接口 ${iface}。`);
  process.exit(1);
}
if (!isPrivateIPv4(probe.address)) {
  console.error(
    `接口 ${iface} 的地址 ${probe.address} 不是私有地址；这可能不是家里 WiFi/热点。`,
  );
  process.exit(1);
}
if (!probe.gatewayIp) {
  console.error("无法确定网关 IP；请确认网络已连接后重试。");
  process.exit(1);
}
if (!inSubnet(probe.gatewayIp, probe.address, probe.netmask)) {
  console.error(
    `网关 ${probe.gatewayIp} 不在 ${probe.subnet} 内；接口 ${iface} 可能不是这个网络的接口。`,
  );
  process.exit(1);
}
if (!noMac && !probe.gatewayMac) {
  console.error("无法读取网关 MAC（可稍后重试，或加 --no-mac 降低校验强度）。");
  process.exit(1);
}

const file = defaultNetworksFile();
let data = { version: 1, networks: [] };
try {
  const raw = JSON.parse(fs.readFileSync(file, "utf8"));
  if (Array.isArray(raw?.networks)) data = raw;
} catch {
  // start fresh
}

data.version = 1;
data.networks = data.networks.filter((entry) => entry?.name !== name);
data.networks.push({
  name,
  interface: iface,
  gatewayIp: probe.gatewayIp,
  gatewayMac: probe.gatewayMac || null,
  subnetAtTrust: probe.subnet,
  requireMac: !noMac && Boolean(probe.gatewayMac),
  trustedAt: new Date().toISOString(),
});

fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
const tmp = `${file}.${process.pid}.tmp`;
fs.writeFileSync(tmp, `${JSON.stringify(data, null, 2)}\n`, { mode: 0o600 });
fs.renameSync(tmp, file);
fs.chmodSync(file, 0o600);

console.log(`已信任网络 "${name}"`);
console.log("");
console.log(describeProbe(probe));
console.log("");
console.log(`写入：${file}`);
console.log(
  noMac
    ? "校验规则：接口 + 网关 IP（未校验 MAC）"
    : "校验规则：接口 + 网关 IP + 网关 MAC",
);
console.log("");
console.log(
  `现在把手机连到同一个网络，打开 https://${process.env.GLIMPSE_HOSTNAME || bonjourHost()}:${process.env.GLIMPSE_PORT || 3443}`,
);
