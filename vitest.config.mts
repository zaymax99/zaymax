import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Local EAS archive inspections contain a copy of the tests, not another suite.
    include: ["tests/**/*.test.{ts,tsx}"],
  },
});
