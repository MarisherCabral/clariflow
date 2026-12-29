import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Above the 10 MB file limit, so the API can reject large files itself.
  experimental: { middlewareClientMaxBodySize: "12mb" },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${process.env.API_URL ?? "http://localhost:3001"}/:path*` }];
  },
};

export default nextConfig;
