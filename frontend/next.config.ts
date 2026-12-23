import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // "standalone" output is added in Phase 7 for production images.
  images: {
    qualities: [75, 80, 85],
  },
};

export default nextConfig;

