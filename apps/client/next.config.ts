import path from "path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@studio-haveli/shared"],
  outputFileTracingRoot: path.resolve(__dirname, "../.."),
};

export default nextConfig;
