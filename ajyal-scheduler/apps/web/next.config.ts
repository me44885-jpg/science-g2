import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // حزمة مستقلة صغيرة لصورة Docker (خادم المدرسة)
  output: "standalone",
  // يسمح بفتح خادم التطوير عبر 127.0.0.1 إضافةً إلى localhost (Next 16 يحجبه افتراضيًا)
  allowedDevOrigins: ["127.0.0.1"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  images: {
    remotePatterns: [{ protocol: "http", hostname: "127.0.0.1" }, { protocol: "https", hostname: "*.supabase.co" }],
  },
};

export default nextConfig;
