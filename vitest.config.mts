import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const root = fileURLToPath(new URL(".", import.meta.url)).replace(/\\/g, "/");

export default defineConfig({
  // Mirror tsconfig's "@/*" path so unmocked app modules resolve in tests.
  resolve: {
    alias: [
      {
        find: /^@\//,
        replacement: root.endsWith("/") ? root : `${root}/`,
      },
    ],
  },
  test: {
    // Local EAS archive inspections contain a copy of the tests, not another suite.
    include: ["tests/**/*.test.{ts,tsx}"],
  },
});
