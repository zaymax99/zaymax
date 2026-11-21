import { describe, expect, it } from "vitest";

import { ZAYMAX_DESIGN } from "../constants/zaymax-design";

describe("Zaymax design tokens", () => {
  it("uses one gold accent for the primary action with dark text on it", () => {
    const { colors } = ZAYMAX_DESIGN;
    expect(colors.action).toBe("#E8C46C");
    expect(colors.action).toBe(colors.accent);
    expect(colors.onAction).toBe("#241A02");
    // Former gold/emerald accents resolve to the single gold accent.
    expect(colors.gold).toBe(colors.accent);
    expect(colors.emerald).toBe(colors.accent);
    expect(colors.success).toBe(colors.accent);
    // Destructive meaning stays distinct from the accent.
    expect(colors.danger).not.toBe(colors.accent);
  });

  it("keeps soft emerald surfaces visually subtle", () => {
    const alpha = Number(
      ZAYMAX_DESIGN.colors.emeraldSoft.match(/,\s*([0-9.]+)\)$/)?.[1],
    );

    expect(alpha).toBeGreaterThan(0);
    expect(alpha).toBeLessThanOrEqual(0.08);
  });

  it("uses flat opaque surfaces over a dark neutral base", () => {
    const borderAlpha = Number(
      ZAYMAX_DESIGN.colors.border.match(/,\s*([0-9.]+)\)$/)?.[1],
    );

    expect(ZAYMAX_DESIGN.colors.background).toBe("#111214");
    // Opaque hex fills, no translucent smoke.
    expect(ZAYMAX_DESIGN.colors.surface).toMatch(/^#[0-9A-F]{6}$/i);
    expect(ZAYMAX_DESIGN.colors.surfaceRaised).toMatch(/^#[0-9A-F]{6}$/i);
    expect(borderAlpha).toBeGreaterThan(0);
    expect(borderAlpha).toBeLessThanOrEqual(0.16);
    expect(ZAYMAX_DESIGN.radius.card).toBe(20);
    expect(ZAYMAX_DESIGN.radius.hero).toBeGreaterThan(
      ZAYMAX_DESIGN.radius.card,
    );
  });

  it("keeps interactions fast", () => {
    expect(ZAYMAX_DESIGN.motion.quick).toBeLessThanOrEqual(100);
    expect(ZAYMAX_DESIGN.motion.standard).toBeLessThanOrEqual(180);
  });

  it("uses a clear, quieter text hierarchy instead of black-weight secondary labels", () => {
    const { pageTitle, sectionTitle, eyebrow, body, button } =
      ZAYMAX_DESIGN.typography;
    expect(pageTitle.fontSize).toBeGreaterThan(sectionTitle.fontSize);
    expect(sectionTitle.fontSize).toBeGreaterThan(body.fontSize);
    expect(Number(pageTitle.fontWeight)).toBe(700);
    expect(Number(eyebrow.fontWeight)).toBeLessThanOrEqual(600);
    expect(Number(button.fontWeight)).toBeLessThanOrEqual(600);
    // Sentence-case eyebrows, no spaced capitals.
    expect(eyebrow.letterSpacing).toBe(0);
  });
});
