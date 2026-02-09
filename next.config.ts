import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: {
    // @ts-expect-error - buildActivity is valid at runtime but might be missing from types in some versions
    buildActivity: false,
  },
};

export default nextConfig;
