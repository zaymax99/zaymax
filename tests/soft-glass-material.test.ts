import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { ZAYMAX_DESIGN } from "../constants/zaymax-design";

const read = (file: string) =>
  readFileSync(path.join(process.cwd(), file), "utf8");
const alpha = (color: string) => Number(color.match(/,\s*([0-9.]+)\)$/)?.[1]);
const luminance = (hex: string) =>
  [1, 3, 5].reduce(
    (sum, offset) => sum + parseInt(hex.slice(offset, offset + 2), 16),
    0,
  );

describe("flat Fokus surfaces", () => {
  it("keeps a compact nested radius hierarchy on a flat, shadowless base", () => {
    const { radius, colors, shadow } = ZAYMAX_DESIGN;
    expect(radius.input).toBe(14);
    expect(radius.nested).toBe(16);
    expect(radius.card).toBe(20);
    expect(radius.hero).toBe(24);
    expect(radius.nested).toBeGreaterThan(radius.input);
    expect(radius.card).toBeGreaterThan(radius.nested);
    expect(radius.hero).toBeGreaterThan(radius.card);
    expect(colors.background).toBe("#111214");
    expect(alpha(colors.border)).toBeLessThanOrEqual(0.08);
    expect(alpha(colors.borderStrong)).toBeLessThanOrEqual(0.12);
    expect(shadow.shadowOpacity).toBe(0);
    expect(shadow.elevation).toBe(0);
  });

  it("uses the same subdued borders for utility styles and native surfaces", () => {
    const require = createRequire(import.meta.url);
    const { themeColors } = require("../theme.config.js");
    expect(themeColors.border.dark).toBe(ZAYMAX_DESIGN.colors.border);
    expect(themeColors.border.light).toBe(ZAYMAX_DESIGN.colors.border);
    expect(themeColors.surface.dark).toBe(ZAYMAX_DESIGN.colors.surface);
    expect(themeColors.surface.light).toBe(ZAYMAX_DESIGN.colors.surface);
  });

  it("uses opaque surfaces with a subtle raised-card hierarchy and no reflections", () => {
    const { colors, glass } = ZAYMAX_DESIGN;
    for (const color of [
      colors.background,
      colors.surfaceSoft,
      colors.surface,
      colors.surfaceRaised,
    ]) {
      expect(color).toMatch(/^#[0-9A-F]{6}$/i);
    }
    expect(colors.surface).toBe("#1B1D20");
    expect(colors.surfaceRaised).toBe("#23262A");
    expect(luminance(colors.surfaceRaised)).toBeGreaterThan(
      luminance(colors.surface),
    );
    expect(luminance(colors.surfaceSoft)).toBeLessThan(
      luminance(colors.surface),
    );
    expect(luminance(colors.background)).toBeLessThan(
      luminance(colors.surfaceSoft),
    );
    expect(glass.reflectionOpacity).toBe(0);
    expect(glass.contentReflectionOpacity).toBe(0);
    expect(glass.raisedReflectionOpacity).toBe(0);
  });

  it("renders a flat fill without blur or reflections while keeping accessible outlines", () => {
    const material = read("components/glass-material.tsx");
    expect(material).not.toContain("BlurView");
    expect(material).not.toContain("GlassReflection");
    expect(material).toContain('pointerEvents="none"');
    expect(material).toContain("ZAYMAX_DESIGN.colors.surfaceRaised");
    expect(material).toContain("ZAYMAX_DESIGN.colors.surface");
    expect(material).not.toContain("height: StyleSheet.hairlineWidth");
    expect(material).toContain('borderCurve: "continuous"');
    expect(material).toContain('borderColor: "#8E8E93"');
    expect(material).toContain(
      'zIndex: Platform.OS === "web" ? -1 : undefined',
    );
  });
});
