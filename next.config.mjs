/** @type {import('next').NextConfig} */

const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  output: "export",
  experimental: {
    optimizePackageImports: ["@phosphor-icons/react"],
  },
  images: {
    unoptimized: true,
    remotePatterns: [
      { protocol: "https", hostname: "www.figma.com" },
    ],
  },
};

export default nextConfig;
