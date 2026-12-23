import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["firebase-admin", "@google-cloud/firestore", "google-gax"],
  // the pages and the API read these files while running, so they have to be shipped with the server
  outputFileTracingIncludes: { "/*": ["data/**/*"] },
  turbopack: { root: process.cwd() },
};

export default nextConfig;
