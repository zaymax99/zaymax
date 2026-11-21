import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { ZAYMAX_DESIGN } from "../constants/zaymax-design";

const read = (file: string) =>
  readFileSync(path.join(process.cwd(), file), "utf8");

describe("static ZAYMAX background", () => {
  const container = read("components/screen-container.tsx");

  it("uses a flat dark neutral backdrop instead of a visible gradient", () => {
    const colors = [
      ZAYMAX_DESIGN.colors.backgroundTop,
      ZAYMAX_DESIGN.colors.backgroundMiddle,
      ZAYMAX_DESIGN.colors.background,
    ];
    for (const hex of colors) {
      const channels = [1, 3, 5].map((offset) =>
        parseInt(hex.slice(offset, offset + 2), 16),
      );
      // Near-neutral, dark grey.
      expect(Math.max(...channels) - Math.min(...channels)).toBeLessThanOrEqual(
        4,
      );
      expect(Math.max(...channels)).toBeLessThanOrEqual(24);
    }
    // Flat: every gradient stop resolves to the same base colour.
    expect(new Set(colors).size).toBe(1);
    expect(colors[2]).toBe("#111214");
    expect(container).not.toContain("RadialGradient");
    expect(container).not.toContain("Animated");
    expect(container).not.toContain("BlurView");
  });

  it("keeps the decoration behind safe areas and scroll content, outside hit testing", () => {
    expect(container.indexOf("<AppBackdrop />")).toBeLessThan(
      container.indexOf("<SafeAreaView"),
    );
    expect(container).toContain("...StyleSheet.absoluteFillObject");
    expect(container).toContain('pointerEvents="none"');
    expect(container).toContain(
      'importantForAccessibility="no-hide-descendants"',
    );
    expect(container).toContain(
      "backgroundColor: ZAYMAX_DESIGN.colors.background",
    );
    expect(container).toContain("!highContrast &&");
    expect(container).toContain("useId()");
    expect(container).toContain("id={gradientId}");
  });

  it("retains dark boot and navigation fallbacks instead of adding a second web background", () => {
    const css = read("global.css");
    expect(css).toContain("background: #111214;");
    expect(css).toContain("color-scheme: dark;");
    expect(css).not.toContain("gradient(");
    const root = read("app/_layout.tsx");
    expect(root).toContain("contentStyle: { backgroundColor: APP_BACKGROUND }");
    const tabs = read("app/(tabs)/_layout.tsx");
    expect(tabs).toContain(
      "sceneStyle: { backgroundColor: colors.background }",
    );
  });
});
