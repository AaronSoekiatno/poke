import { randomBytes } from "node:crypto";
import react from "@vitejs/plugin-react";
import { loadEnv, type Connect } from "vite";
import { defineConfig } from "vitest/config";

// Only the development server injects React Refresh scripts and live styles.
const devNonce = randomBytes(24).toString("base64");

function contentPolicy(authOrigin: string, nonce?: string) {
  const local = nonce ? `'self' 'nonce-${nonce}'` : "'self'";
  return [
    "default-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    `script-src ${local} https://challenges.cloudflare.com`,
    "frame-src https://challenges.cloudflare.com",
    `style-src ${local}`,
    "img-src 'self' https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/",
    "manifest-src 'self'",
    (nonce ? "connect-src 'self' ws://localhost:3000 ws://127.0.0.1:3000" : "connect-src 'self'") + authOrigin,
  ].join("; ");
}

function securityHeaders(authOrigin: string, nonce?: string) {
  return {
    "Content-Security-Policy": contentPolicy(authOrigin, nonce) + "; frame-ancestors 'none'",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  };
}

const thumbnailCache = "public, max-age=31536000, immutable";
const cacheThumbnails: Connect.NextHandleFunction = (_request, response, next) => {
  response.setHeader("Cache-Control", thumbnailCache);
  next();
};

export default defineConfig(({ mode }) => {
  const url = loadEnv(mode, process.cwd()).VITE_SUPABASE_URL;
  const authOrigin = url ? " " + new URL(url).origin : "";
  const productionHeaders = securityHeaders(authOrigin);
  return {
    plugins: [
      react(),
      {
        name: "thumbnail-cache",
        configureServer({ middlewares }) {
          middlewares.use("/thumbnails/", cacheThumbnails);
        },
        configurePreviewServer({ middlewares }) {
          middlewares.use("/thumbnails/", cacheThumbnails);
        },
      },
      {
        name: "development-csp",
        apply: "serve",
        config: () => ({ html: { cspNonce: devNonce } }),
      },
      {
        name: "static-security-headers",
        apply: "build",
        transformIndexHtml(html) {
          // Static hosts without header support can still enforce resource restrictions.
          return html.replace("<head>", `<head>
      <meta http-equiv="Content-Security-Policy" content="${contentPolicy(authOrigin)}" />`);
        },
        generateBundle() {
          const lines = Object.entries(productionHeaders).map(([name, value]) => `  ${name}: ${value}`);
          this.emitFile({ type: "asset", fileName: "_headers",
            source: `/*\n${lines.join("\n")}\n/thumbnails/*\n  Cache-Control: ${thumbnailCache}\n` });
        },
      },
    ],
    server: { port: 3000, strictPort: true, headers: securityHeaders(authOrigin, devNonce) },
    preview: { headers: productionHeaders },
    build: { outDir: "build" },
    test: {
      environment: "jsdom",
      setupFiles: ["./src/setupTests.ts"],
    },
  };
});
