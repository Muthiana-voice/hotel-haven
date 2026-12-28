// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only), VITE_* env injection, @ path alias, React/TanStack dedupe, error logger
//     plugins, and sandbox detection (port/host/strictPort).
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression (compressPublicAssets, vite-plugin-compression):
// hosting already compresses at the edge.
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

// No Render (RENDER=true) as fotos são reduzidas antes de o servidor as registar.
if (process.env.RENDER) await import("./scripts/shrink-images.mjs");

export default defineConfig({
  // Render runs a standard Node.js server, not a Cloudflare Worker.
  nitro: {
    preset: "node-server",
    // As fotos ficam guardadas no telemóvel durante uma semana.
    routeRules: { "/hotels/**": { headers: { "cache-control": "public, max-age=604800" } } },
  },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
