import react from "@vitejs/plugin-react";
import tailwind from "tailwindcss";
import { defineConfig, loadEnv, type Plugin } from "vite";

// Values that are baked into the site at build time and must never be empty in a build.
// (A deploy built without VITE_META_PIXEL_ID silently turned the Meta Pixel off.)
const REQUIRED_BUILD_ENV = [
  "VITE_META_PIXEL_ID",
  "VITE_SUPABASE_URL",
  "VITE_SUPABASE_ANON_KEY",
];

/** Stops the build if a Supabase secret / service_role key would end up in the public files. */
const blockSecretKeys = (): Plugin => ({
  name: "block-secret-keys",
  generateBundle(_options, bundle) {
    for (const file of Object.values(bundle)) {
      const text = file.type === "chunk" ? file.code : String(file.source);
      const hasServiceJwt = (text.match(/eyJ[\w-]+\.eyJ[\w-]+/g) || []).some((jwt) =>
        Buffer.from(jwt.split(".")[1], "base64url").toString().includes('"service_role"')
      );
      if (hasServiceJwt || /sb_secret_[\w-]{10,}/.test(text)) {
        this.error(`Supabase secret key found in ${file.fileName}. It must never be in the website.`);
      }
    }
  },
});

// https://vite.dev/config/
export default defineConfig(({ command, mode }) => {
  if (command === "build") {
    const env = loadEnv(mode, process.cwd(), "VITE_");
    const missing = REQUIRED_BUILD_ENV.filter((name) => !(env[name] || "").trim());
    if (missing.length) {
      throw new Error(
        `Build stopped: missing required environment variable(s): ${missing.join(", ")}.\n` +
          `Add them to .env (or the build environment) before building/deploying.`
      );
    }
  }

  return {
  plugins: [react(), blockSecretKeys()],
  base: "/", // Root path
  css: {
    postcss: {
      plugins: [tailwind()],
    },
  },
  build: {
    // Enable minification (esbuild is faster than terser)
    minify: 'esbuild',
    // Optimize chunk splitting
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;

          // React core + router in one chunk. They only depend on each other, so this chunk
          // never imports another chunk - that rules out the circular-import race from
          // https://github.com/vitejs/vite/issues/12209 that the old "everything in one
          // vendor chunk" setup was guarding against.
          if (/[\\/]node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom)[\\/]/.test(id)) {
            return 'react-vendor';
          }
          if (id.includes('@supabase')) return 'supabase-vendor';

          // Every other library: let Rollup place it next to the code that uses it, so
          // admin/dashboard-only libraries (jspdf, html2canvas, qrcode, recharts...) load only
          // there instead of on every page. (Pinning e.g. recharts to its own chunk pulls shared
          // helpers into it and makes every page preload it.)
          return undefined;
        },
        // Optimize chunk file names
        chunkFileNames: 'assets/js/[name]-[hash].js',
        entryFileNames: 'assets/js/[name]-[hash].js',
        assetFileNames: 'assets/[ext]/[name]-[hash].[ext]',
      },
    },
    // Increase chunk size warning limit
    chunkSizeWarningLimit: 1000,
    // Enable source maps for production debugging (optional, can disable for smaller builds)
    sourcemap: false,
  },
  // Optimize dependencies
  optimizeDeps: {
    include: ['react', 'react-dom', 'react-router-dom', 'framer-motion'],
  },
};
});
