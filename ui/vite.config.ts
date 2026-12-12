import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";
export default defineConfig(({ mode }) => ({
  resolve: {
    alias:
      mode === "share"
        ? [
            {
              find: "./worker?worker&inline",
              replacement: fileURLToPath(
                new URL("./src/shell/replay-only.ts", import.meta.url),
              ),
            },
          ]
        : [],
  },
  base: "./",
  plugins: [viteSingleFile()],
  esbuild: { jsx: "automatic" },
  define: { __SHARE__: JSON.stringify(mode === "share") },
  build: {
    target: "es2022",
    outDir: mode === "share" ? "share" : "dist",
    reportCompressedSize: false,
  },
  worker: { format: "iife" },
}));
