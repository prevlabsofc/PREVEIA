import type { NextConfig } from "next";
import path from "path";
import { withSentryConfig } from "@sentry/nextjs/config";

const supabaseHost = (() => {
  try {
    const u = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
    return u ? new URL(u).origin : "https://*.supabase.co";
  } catch {
    return "https://*.supabase.co";
  }
})();

const posthogHost =
  process.env.NEXT_PUBLIC_POSTHOG_HOST?.replace(/\/$/, "") ||
  "https://us.i.posthog.com";

/** CSP: Anthropic só no servidor (não liberar connect-src para api.anthropic.com). */
// Cloudflare Web Analytics injeta static.cloudflareinsights.com/beacon.min.js fora do script-src.
// Não liberar esse domínio na CSP: desligar Web Analytics no painel Cloudflare (ação do dono).
const contentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "form-action 'self'",
  `script-src 'self' 'unsafe-inline' 'unsafe-eval' https://challenges.cloudflare.com https://js.sentry-cdn.com https://browser.sentry-cdn.com ${posthogHost}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  `connect-src 'self' ${supabaseHost} wss://*.supabase.co https://*.sentry.io https://*.ingest.sentry.io ${posthogHost} https://challenges.cloudflare.com https://servicodados.ibge.gov.br https://viacep.com.br https://brasilapi.com.br`,
  "frame-src 'self' blob: https://challenges.cloudflare.com",
  "worker-src 'self' blob:",
  "media-src 'self' blob:",
].join("; ");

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
  // Modelos .docx — só a pasta templates/folha-rosto (caminho estático no gerador).
  outputFileTracingIncludes: {
    '/api/folha-rosto': ['./templates/folha-rosto/**/*'],
    '/api/seguro-defeso/folha-rosto': ['./templates/folha-rosto/**/*'],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: contentSecurityPolicy,
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value:
              "camera=(self), microphone=(self), geolocation=(), payment=(), usb=()",
          },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
      {
        source: "/api/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
    ];
  },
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
