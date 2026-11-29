import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Lead imports send the parsed sheet (up to 8 MB files) through server actions.
    serverActions: { bodySizeLimit: "10mb" },
  },
};

export default nextConfig;
