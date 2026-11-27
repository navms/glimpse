import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: { unoptimized: true },
  allowedDevOrigins: ["127.0.0.1", "172.20.10.10"],
  devIndicators: false,
};

export default nextConfig;
