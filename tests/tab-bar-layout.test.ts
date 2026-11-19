import { describe, expect, it } from "vitest";

import {
  getTabBarLayout,
  getTabSelectionLayout,
  TAB_BAR_METRICS,
} from "../lib/tab-bar-layout";

describe("floating tab bar geometry", () => {
  it.each([280, 320, 360, 375, 390, 430, 768, 1024])(
    "keeps equal margins and stays inside a %i-point screen",
    (screenWidth) => {
      const layout = getTabBarLayout({ screenWidth, bottomInset: 34 });
      expect(layout.left).toBeGreaterThanOrEqual(20);
      expect(layout.width).toBeLessThanOrEqual(TAB_BAR_METRICS.maxWidth);
      expect(layout.left + layout.width).toBeLessThan(screenWidth);
      expect(screenWidth - layout.left - layout.width).toBeCloseTo(layout.left);
    },
  );

  it.each([0, 12, 21, 34, 48])(
    "keeps the navigation entirely above a %i-point home-indicator inset",
    (bottomInset) => {
      const layout = getTabBarLayout({ screenWidth: 390, bottomInset });
      expect(layout.bottom).toBeGreaterThanOrEqual(bottomInset);
      expect(layout.bottom).toBeGreaterThanOrEqual(8);
      expect(layout.height).toBe(56);
    },
  );

  it.each([1, 1.2, 1.5, 2, 3.1])(
    "fits both icon and scaled text at font scale %s without shrinking touch targets",
    (fontScale) => {
      const layout = getTabBarLayout({
        screenWidth: 320,
        bottomInset: 34,
        fontScale,
      });
      const touchHeight = layout.height - TAB_BAR_METRICS.rowPadding * 2;
      const contentHeight = touchHeight - TAB_BAR_METRICS.buttonPadding * 2 - 2;
      const scaledLabel =
        TAB_BAR_METRICS.labelLineHeight *
        Math.min(fontScale, TAB_BAR_METRICS.maxFontScale);

      expect(touchHeight).toBeGreaterThanOrEqual(44);
      expect(contentHeight).toBeGreaterThanOrEqual(
        TAB_BAR_METRICS.iconHeight + TAB_BAR_METRICS.contentGap + scaledLabel,
      );
      expect(layout.height).toBeLessThanOrEqual(60);
    },
  );

  it("has finite nonnegative geometry before window metrics become available", () => {
    const layout = getTabBarLayout({
      screenWidth: NaN,
      bottomInset: NaN,
      fontScale: NaN,
    });
    for (const value of Object.values(layout)) {
      expect(Number.isFinite(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(0);
    }
  });

  it.each([
    [59, 0],
    [0, 59],
    [59, 59],
  ])(
    "centers inside the safe landscape width with left %i and right %i insets",
    (leftInset, rightInset) => {
      const screenWidth = 844;
      const layout = getTabBarLayout({
        screenWidth,
        bottomInset: 21,
        leftInset,
        rightInset,
      });
      expect(layout.left).toBeGreaterThan(leftInset);
      expect(layout.left + layout.width).toBeLessThan(screenWidth - rightInset);
      expect(layout.left - leftInset).toBeCloseTo(
        screenWidth - rightInset - layout.left - layout.width,
      );
    },
  );
});

describe("sliding tab selection", () => {
  it.each([280, 320, 390, 430, 844])(
    "is centered behind each equal-width tab without leaving the %i-point screen",
    (screenWidth) => {
      const bar = getTabBarLayout({
        screenWidth,
        bottomInset: 34,
        fontScale: 1.5,
      });
      const innerWidth = bar.width - TAB_BAR_METRICS.rowPadding * 2;
      for (let selectedIndex = 0; selectedIndex < 2; selectedIndex++) {
        const pill = getTabSelectionLayout({
          barWidth: bar.width,
          barHeight: bar.height,
          routeCount: 2,
          selectedIndex,
        });
        const left = pill.left + pill.translateX;
        expect(left + pill.width / 2).toBeCloseTo(
          TAB_BAR_METRICS.rowPadding + (innerWidth / 2) * (selectedIndex + 0.5),
        );
        expect(left).toBeGreaterThanOrEqual(TAB_BAR_METRICS.rowPadding);
        expect(left + pill.width).toBeLessThanOrEqual(bar.width);
        expect(pill.top * 2 + pill.height).toBe(bar.height);
        expect(pill.height).toBeGreaterThanOrEqual(44);
        expect(pill.width).toBeLessThan(innerWidth / 2);
      }
    },
  );

  it("leaves restrained breathing room around the selected segment", () => {
    const bar = getTabBarLayout({ screenWidth: 390, bottomInset: 34 });
    const pill = getTabSelectionLayout({
      barWidth: bar.width,
      barHeight: bar.height,
      routeCount: 2,
      selectedIndex: 1,
    });
    const slotWidth = (bar.width - TAB_BAR_METRICS.rowPadding * 2) / 2;

    expect(slotWidth - pill.width).toBe(
      TAB_BAR_METRICS.selectionHorizontalInset * 2,
    );
    expect(pill.top).toBe(TAB_BAR_METRICS.selectionVerticalInset);
    expect(pill.height).toBe(44);
  });

  it.each([0, 1])("mirrors selected tab %i for RTL", (selectedIndex) => {
    const input = { barWidth: 300, barHeight: 56, routeCount: 2 };
    const rtl = getTabSelectionLayout({ ...input, selectedIndex, isRTL: true });
    const mirrored = getTabSelectionLayout({
      ...input,
      selectedIndex: 1 - selectedIndex,
    });
    expect(rtl).toEqual(mirrored);
  });

  it("clamps stale selection indices during route changes", () => {
    const input = { barWidth: 300, barHeight: 56, routeCount: 2 };
    expect(getTabSelectionLayout({ ...input, selectedIndex: -1 })).toEqual(
      getTabSelectionLayout({ ...input, selectedIndex: 0 }),
    );
    expect(getTabSelectionLayout({ ...input, selectedIndex: 8 })).toEqual(
      getTabSelectionLayout({ ...input, selectedIndex: 1 }),
    );
  });

  it("does not produce invalid transforms before layout or routes are ready", () => {
    const pill = getTabSelectionLayout({
      barWidth: NaN,
      barHeight: NaN,
      routeCount: 0,
      selectedIndex: NaN,
    });
    for (const value of Object.values(pill)) {
      expect(Number.isFinite(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(0);
    }
  });
});
