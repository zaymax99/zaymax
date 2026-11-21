import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

describe("content glass paint order", () => {
  it("keeps the web blur behind static input text without changing native layering", () => {
    const source = readFileSync(
      path.join(process.cwd(), "components/glass-material.tsx"),
      "utf8",
    );
    expect(source).toContain('zIndex: Platform.OS === "web" ? -1 : undefined');
    expect(source).toContain('pointerEvents="none"');
    // Fokus: a flat opaque fill instead of a blur material behind content.
    expect(source).not.toContain("BlurView");
    expect(source).toContain("ZAYMAX_DESIGN.colors.surface");
  });
});
