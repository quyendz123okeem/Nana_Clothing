export default {
  experimental: { cpus: 2 },
  webpack(config, { dev }) {
    // Avoid stale filesystem cache entries on repeated Windows production builds.
    if (!dev && process.platform === "win32") config.cache = false;
    return config;
  },
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination:
          (process.env.API_ORIGIN || "http://127.0.0.1:4000") + "/api/:path*",
      },
    ];
  },
};
