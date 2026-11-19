export const TAB_BAR_METRICS = {
  maxWidth: 300,
  iconHeight: 20,
  labelLineHeight: 13,
  contentGap: 2,
  rowPadding: 4,
  buttonPadding: 4,
  selectionHorizontalInset: 3,
  selectionVerticalInset: 6,
  maxFontScale: 1.5,
} as const;

/** Keep the whole icon/label group inside a reachable, safe-area-aware pill. */
export function getTabBarLayout({
  screenWidth,
  bottomInset,
  fontScale = 1,
  leftInset = 0,
  rightInset = 0,
}: {
  screenWidth: number;
  bottomInset: number;
  fontScale?: number;
  leftInset?: number;
  rightInset?: number;
}) {
  const width = Number.isFinite(screenWidth) ? Math.max(0, screenWidth) : 0;
  const inset = Number.isFinite(bottomInset) ? Math.max(0, bottomInset) : 0;
  const scale = Number.isFinite(fontScale)
    ? Math.min(Math.max(fontScale, 1), TAB_BAR_METRICS.maxFontScale)
    : 1;
  const horizontalMargin = width < 360 ? 20 : 26;
  const safeLeft = Number.isFinite(leftInset)
    ? Math.min(Math.max(leftInset, 0), width)
    : 0;
  const safeRight = Number.isFinite(rightInset)
    ? Math.min(Math.max(rightInset, 0), width - safeLeft)
    : 0;
  const safeWidth = width - safeLeft - safeRight;
  const barWidth = Math.min(
    Math.max(safeWidth - horizontalMargin * 2, 0),
    TAB_BAR_METRICS.maxWidth,
  );
  const contentHeight =
    TAB_BAR_METRICS.iconHeight +
    TAB_BAR_METRICS.contentGap +
    TAB_BAR_METRICS.labelLineHeight * scale;

  return {
    width: barWidth,
    left: safeLeft + (safeWidth - barWidth) / 2,
    bottom: Math.max(inset, 8),
    height: Math.max(
      56,
      Math.ceil(
        contentHeight +
          (TAB_BAR_METRICS.rowPadding + TAB_BAR_METRICS.buttonPadding) * 2 +
          2,
      ),
    ),
  };
}

/** Uses the same equal-width slots as the real tab buttons, including RTL. */
export function getTabSelectionLayout({
  barWidth,
  barHeight,
  routeCount,
  selectedIndex,
  isRTL = false,
}: {
  barWidth: number;
  barHeight: number;
  routeCount: number;
  selectedIndex: number;
  isRTL?: boolean;
}) {
  const count = Number.isFinite(routeCount)
    ? Math.max(1, Math.floor(routeCount))
    : 1;
  const selected = Number.isFinite(selectedIndex)
    ? Math.min(Math.max(Math.floor(selectedIndex), 0), count - 1)
    : 0;
  const width = Number.isFinite(barWidth) ? Math.max(0, barWidth) : 0;
  const height = Number.isFinite(barHeight) ? Math.max(0, barHeight) : 0;
  const horizontalInset = Math.min(TAB_BAR_METRICS.rowPadding, width / 2);
  const innerWidth = Math.max(0, width - horizontalInset * 2);
  const slotWidth = innerWidth / count;
  const pillInset = Math.min(
    TAB_BAR_METRICS.selectionHorizontalInset,
    slotWidth / 2,
  );
  const verticalInset = Math.min(
    Math.max(
      TAB_BAR_METRICS.rowPadding,
      TAB_BAR_METRICS.selectionVerticalInset,
    ),
    height / 2,
  );
  const visualIndex = isRTL ? count - 1 - selected : selected;

  return {
    width: Math.max(0, slotWidth - pillInset * 2),
    height: height - verticalInset * 2,
    left: horizontalInset + pillInset,
    top: verticalInset,
    translateX: visualIndex * slotWidth,
  };
}
