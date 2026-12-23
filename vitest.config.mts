import { basename } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vitest/config";

/**
 * A static image import as Next gives it (`StaticImageData`), not as Vite
 * does (a string): the images of N1 (src/assets/n1) are read through `.src`.
 */
const staticImages: Plugin = {
  name: "static-images",
  enforce: "pre",
  load(id) {
    if (!/\/src\/assets\/.+\.(avif|webp|png|jpe?g|svg)$/.test(id)) return null;
    return `export default { src: ${JSON.stringify(`/_next/static/media/${basename(id)}`)}, width: 0, height: 0 };`;
  },
};

// Unit tests for the pure modules only (no DOM). Component tests would need
// a jsdom environment; add it per-file with `// @vitest-environment jsdom`.
export default defineConfig({
  plugins: [staticImages],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: ["src/**/*.test.{ts,tsx}"],
    environment: "node",
  },
});
