import type { NextConfig } from "next";
import path from "path";
import { withSentryConfig } from "@sentry/nextjs/config";

const nextConfig: NextConfig = {
  // Permite builds isolados em paralelo (PREVEIA_DIST_DIR=.next-xxx).
  ...(process.env.PREVEIA_DIST_DIR
    ? { distDir: process.env.PREVEIA_DIST_DIR }
    : {}),
  // Evita o Turbopack escolher C:\Users\User por causa de package-lock.json fora do repo.
  turbopack: {
    root: path.resolve(__dirname),
  },
  // sharp: rasterização opcional da timeline no DOCX SM Rural
  serverExternalPackages: ['sharp', '@resvg/resvg-js'],
};

const sentryAuthToken = process.env.SENTRY_AUTH_TOKEN?.trim();

export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: sentryAuthToken,
  silent: !process.env.CI,
  widenClientFileUpload: true,
  sourcemaps: {
    // Sem token: não tenta upload (build local / sem env).
    disable: !sentryAuthToken,
  },
  release: {
    name:
      process.env.VERCEL_GIT_COMMIT_SHA ||
      process.env.SENTRY_RELEASE ||
      undefined,
  },
});
