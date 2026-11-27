import nextEnv from "@next/env";

import {
  defaultNetworksFile,
  defaultRouteInterface,
  describeProbe,
  evaluate,
  loadTrustedNetworks,
  matchNetwork,
  probeInterface,
} from "../lib/netgate.mjs";

const loadEnvConfig = nextEnv.loadEnvConfig || nextEnv.default?.loadEnvConfig;
if (typeof loadEnvConfig === "function") loadEnvConfig(process.cwd(), true);

const iface = process.env.GLIMPSE_TRUST_IFACE || defaultRouteInterface();
const probe = iface ? await probeInterface(iface, { force: true }) : null;

console.log("当前网络探测：");
console.log(probe ? describeProbe(probe) : "（无法探测）");
console.log("");

const file = defaultNetworksFile();
const trusted = await loadTrustedNetworks(file);
console.log(`可信网络（${file}）：`);
if (!trusted.length) {
  console.log("  （空；非本机访问会全部拒绝）");
} else {
  for (const network of trusted) {
    const mac =
      network.requireMac === false
        ? "不校验 MAC"
        : network.gatewayMac || "未记录 MAC";
    console.log(
      `  - ${network.name}: ${network.interface} · 网关 ${network.gatewayIp} · ${mac}`,
    );
  }
}
console.log("");

const match = probe ? matchNetwork(probe, trusted) : null;
console.log(
  `当前网络匹配：${match ? `可信（${match.name}）` : "不可信 / 未匹配"}`,
);

const loop = await evaluate({
  remoteAddress: "127.0.0.1",
  localAddress: "127.0.0.1",
});
console.log(`本机 loopback：${loop.ok ? "放行（仍需登录）" : "拒绝"}`);

if (probe) {
  const sample = probe.address;
  const gate = await evaluate({ remoteAddress: sample, localAddress: sample });
  console.log(
    `同子网客户端 ${sample}：${
      gate.ok ? `放行（${gate.network || gate.reason}）` : `拒绝（${gate.reason}）`
    }`,
  );
}

process.exitCode = match ? 0 : 1;
