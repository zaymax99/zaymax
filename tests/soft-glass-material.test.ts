import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { ZAYMAX_DESIGN } from "../constants/zaymax-design";

const read = (file: string) =>
  readFileSync(path.join(process.cwd(), file), "utf8");
const alpha = (color: string) => Number(color.match(/,\s*([0-9.]+)\)$/)?.[1]);

describe("soft rounded glass", () => {
  it("keeps a soft nested radius hierarchy without changing the black base", () => {
    const { radius, colors, shadow } = ZAYMAX_DESIGN;
    expect(radius.input).toBeGreaterThanOrEqual(22);
    expect(radius.nested).toBeGreaterThan(radius.input);
    expect(radius.card).toBeGreaterThanOrEqual(34);
    expect(radius.hero).toBeGreaterThan(radius.card);
    expect(colors.background).toBe("#070707");
    expect(alpha(colors.border)).toBeLessThanOrEqual(0.08);
    expect(alpha(colors.borderStrong)).toBeLessThanOrEqual(0.12);
    expect(shadow.shadowRadius).toBeGreaterThanOrEqual(30);
    expect(shadow.shadowOpacity).toBeLessThanOrEqual(0.25);
  });

  it("uses the same subdued borders for utility styles and native surfaces", () => {
    const require = createRequire(import.meta.url);
    const { themeColors } = require("../theme.config.js");
    expect(themeColors.border.dark).toBe(ZAYMAX_DESIGN.colors.border);
    expect(themeColors.border.light).toBe(ZAYMAX_DESIGN.colors.border);
    expect(themeColors.surface.dark).toBe(ZAYMAX_DESIGN.colors.surface);
    expect(themeColors.surface.light).toBe(ZAYMAX_DESIGN.colors.surface);
  });

  it("keeps the smoke translucent with a subtle raised-card hierarchy", () => {
    const { colors, glass } = ZAYMAX_DESIGN;
    expect(alpha(colors.surface)).toBeGreaterThanOrEqual(0.5);
    expect(alpha(colors.surface)).toBeLessThanOrEqual(0.65);
    expect(alpha(colors.surfaceRaised)).toBeGreaterThan(alpha(colors.surface));
    expect(alpha(colors.surfaceRaised)).toBeLessThanOrEqual(0.7);
    expect(alpha(colors.surfaceSoft)).toBeLessThan(alpha(colors.surface));
    expect(glass.reflectionOpacity).toBeGreaterThan(0);
    expect(glass.reflectionOpacity).toBeLessThanOrEqual(0.05);
  });

  it("diffuses reflections without blurring text or weakening accessible outlines", () => {
    const reflection = read("components/glass-reflection.tsx");
    expect(reflection).toContain("<RadialGradient");
    expect(reflection).toContain('offset="100%"');
    expect(reflection).toContain("stopOpacity={0}");
    expect(reflection).toContain("useId()");
    expect(reflection).toContain('pointerEvents="none"');
    expect(reflection).not.toContain("BlurView");

    const material = read("components/glass-material.tsx");
    expect(material).toMatch(/!opaque\s*&&\s*\(?\s*<GlassReflection/);
    expect(material).not.toContain("height: StyleSheet.hairlineWidth");
    expect(material).toContain('borderCurve: "continuous"');
    expect(material).toContain('borderColor: "#8E8E93"');
    expect(material).toContain(
      'zIndex: Platform.OS === "web" ? -1 : undefined',
    );
  });
});
