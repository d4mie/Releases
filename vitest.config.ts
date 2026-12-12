import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    fileParallelism: false,
    env: { DESK_DB_MEMORY: "1" },
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, "src") },
  },
});
