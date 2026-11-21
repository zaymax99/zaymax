import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

function readProjectFile(...segments: string[]) {
  return readFileSync(path.join(process.cwd(), ...segments), "utf8");
}

describe("tab navigation layout", () => {
  const layoutSource = readProjectFile("app", "(tabs)", "_layout.tsx");

  it("renders icon and label inside one centered custom tab button", () => {
    expect(layoutSource).toContain(
      "tabBar={(props) => <ZaymaxTabBar {...props} />}",
    );
    expect(layoutSource).toContain('alignItems: "center"');
    expect(layoutSource).toContain('textAlign: "center"');
    expect(layoutSource).not.toContain("tabBarIcon:");
  });

  it("keeps the floating bar centered with equal screen margins", () => {
    expect(layoutSource).toContain("getTabBarLayout({");
    expect(layoutSource).toContain("style={[styles.barShell, layout]}");
  });

  it("keeps LTR positioning without sending Yoga-only direction styles to web", () => {
    // React Native Web rejects `direction` in StyleSheet.create; native Yoga
    // needs it so the selection layer and reversed RTL row stay in agreement.
    expect(
      layoutSource.match(/web: \{ writingDirection: "ltr" as const \}/g),
    ).toHaveLength(2);
    expect(
      layoutSource.match(/default: \{ direction: "ltr" as const \}/g),
    ).toHaveLength(2);
    expect(layoutSource).not.toMatch(/absoluteFillObject,\s*direction:/);
  });

  it("uses the native-capable glass surface around the whole control group", () => {
    expect(layoutSource).toContain("<LiquidGlassSurface");
    expect(layoutSource).not.toContain("<BlurView");
    expect(layoutSource).toContain("styles.selectionPill");
    expect(layoutSource).toContain("getTabSelectionLayout({");
    expect(layoutSource).toContain(
      "withSpring(selection.translateX, ZAYMAX_DESIGN.motion.spring)",
    );
    expect(layoutSource).toContain("reduceMotion || resized");
    expect(layoutSource).not.toContain("styles.tabButtonFocused");
    expect(layoutSource).not.toContain("iconFrameFocused");
    expect(layoutSource).not.toContain("<GoldAccent");
    expect(layoutSource).not.toContain("styles.tabButtonPressed");
  });

  it("shares native and web keyboard visibility with the dismiss button", () => {
    const dismissSource = readProjectFile(
      "components",
      "keyboard-dismiss-button.tsx",
    );
    expect(layoutSource).toContain("useKeyboardState()");
    expect(dismissSource).toContain("useKeyboardState()");
    expect(layoutSource).not.toContain("Keyboard.addListener");
    expect(layoutSource).toContain("if (keyboardVisible) return null");
  });

  it("keeps translated tabs accessible and respects the navigation events", () => {
    expect(layoutSource).toContain('role="tablist"');
    expect(layoutSource).toContain('accessibilityRole="tab"');
    expect(layoutSource).toContain("aria-selected={focused}");
    expect(layoutSource).toContain("options.tabBarAccessibilityLabel ?? label");
    expect(layoutSource).toContain(
      "maxFontSizeMultiplier={TAB_BAR_METRICS.maxFontScale}",
    );
    expect(layoutSource).toContain('type: "tabPress"');
    expect(layoutSource).toContain('type: "tabLongPress"');
    expect(layoutSource).toContain("!focused && !event.defaultPrevented");
  });

  it("uses calm caption + title headers on Journal and Home", () => {
    // Fokus Journal: date caption and a "Tagebuch" page title, no logo.
    const journal = readProjectFile("app", "(tabs)", "reminders.tsx");
    expect(journal).not.toContain("ZaymaxWordmark");
    expect(journal).not.toContain("ZaymaxWatermark");
    expect(journal).toContain('testID="journal-header"');
    expect(journal).toContain('t("Tagebuch", "Journal", "Dziennik")');

    // Fokus Home: small greeting and a "Heute" page title instead of the logo.
    const home = readProjectFile("app", "(tabs)", "index.tsx");
    expect(home).not.toContain("ZaymaxWordmark");
    expect(home).not.toContain("ZaymaxWatermark");
    expect(home).toContain('testID="home-greeting"');
    expect(home).toContain('t("Heute", "Today", "Dzisiaj")');
  });

  it("keeps Today and Journal as the only tabs and history accessible from Home", () => {
    const tabNames = Array.from(
      layoutSource.matchAll(/<Tabs\.Screen\s+name="([^"]+)"/g),
      (match) => match[1],
    );
    expect(tabNames).toEqual(["index", "reminders"]);
    expect(
      existsSync(path.join(process.cwd(), "app", "(tabs)", "steps.tsx")),
    ).toBe(false);
    expect(readProjectFile("app", "(tabs)", "index.tsx")).toContain(
      'router.push("/training-history" as Href)',
    );
  });

  it("optically aligns the transparent wordmark asset with page titles", () => {
    const wordmarkSource = readProjectFile("components", "zaymax-wordmark.tsx");
    expect(wordmarkSource).toContain("WORDMARK_LEFT_INSET");
    expect(wordmarkSource).toContain("marginLeft:");
    expect(wordmarkSource).toContain("width = 95");
  });

  it("does not render the retired round logo anywhere in the app", () => {
    for (const filename of [
      "settings.tsx",
      "privacy.tsx",
      "training-history.tsx",
      "exercise-history.tsx",
      path.join("workout", "[id].tsx"),
      path.join("workout", "active", "[id].tsx"),
    ]) {
      expect(readProjectFile("app", filename)).not.toContain("ZaymaxWatermark");
    }

    expect(
      existsSync(
        path.join(process.cwd(), "components", "zaymax-watermark.tsx"),
      ),
    ).toBe(false);
  });
});
