import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import catalog from "../assets/app-icons/catalog.json";

const read = (name: string) =>
  readFileSync(path.join(process.cwd(), name), "utf8");
const picker = read("components/app-icon-picker.tsx");

describe("app icon collection UI", () => {
  it("offers the original and all four native alternatives with bundled previews", () => {
    const options = read("lib/app-icon-options.ts");
    expect(catalog.alternates).toHaveLength(4);
    expect(options).toContain('id: "default"');
    expect(options).toContain("nativeName: null");
    expect(options).toContain("...catalog.alternates.map");
    for (const icon of catalog.alternates) {
      expect(options).toContain(`require("../assets/app-icons/${icon.file}")`);
    }
  });

  it("lives in the Settings appearance panel as an accessible row", () => {
    const home = read("app/(tabs)/index.tsx");
    expect(home).not.toContain("<AppIconPicker");
    expect(home).not.toContain("<WebsiteShimmer");

    const settings = read("app/settings.tsx");
    const appearance = settings.indexOf('testID="settings-appearance"');
    expect(appearance).toBeGreaterThan(-1);
    expect(settings).toContain('t("Aussehen", "Appearance", "Wygląd")');
    expect(settings.indexOf('<AppIconPicker variant="row" />')).toBeGreaterThan(
      appearance,
    );

    // The row variant keeps an accessible, comfortably sized target.
    expect(picker).toContain('variant?: "button" | "row"');
    expect(picker).toContain('testID="app-icon-row"');
    expect(picker).toMatch(
      /testID="app-icon-row"\s+accessibilityRole="button"/,
    );
    expect(picker).toContain("minHeight: 48,");
    // The compact button variant remains a 44pt target.
    expect(picker).toContain("style={{ width: 44, height: 44 }}");
    expect(picker).not.toContain("width: 44, height: 44, marginLeft:");
  });

  it("keeps selection accessible, compact and scrollable", () => {
    expect(picker).toContain('accessibilityRole="radio"');
    expect(picker).toContain("checked: selected");
    expect(picker).toContain("aria-checked={selected}");
    expect(picker).toContain("<ScrollView");
    expect(picker).toContain("style={styles.scroll}");
    expect(picker).toContain("scroll: { flexShrink: 1, minHeight: 0 }");
    expect(picker).toContain("onRequestClose={close}");
    expect(picker).toContain("accessibilityViewIsModal");
    expect(picker).toContain('width: "48%"');
    expect(picker).toContain("styles.originalOption");
    expect(picker.indexOf("style={styles.sheetHeading}")).toBeGreaterThan(
      picker.indexOf("<ScrollView"),
    );
    expect(picker).toContain("reduceMotion ? undefined : enterIconSheet");
    expect(picker).not.toContain("FadeInDown");
    expect(picker).toContain("headerCopy: { flex: 1, minWidth: 0 }");
    expect(picker).toContain(
      'optionLabel: { alignItems: "center", width: "100%", minWidth: 0 }',
    );
  });

  it("waits for system confirmation and prevents overlapping updates", () => {
    expect(picker).toContain("if (pending.current || !state?.available");
    expect(picker).toContain("const next = await changeAppIcon(selection)");
    expect(picker).toContain(
      "if (!next.available || next.currentIcon !== selection)",
    );
    expect(picker).toContain("token !== request.current");
    expect(picker.indexOf("if (!next.available")).toBeLessThan(
      picker.indexOf("setChanged(true)"),
    );
    expect(picker).not.toMatch(/AsyncStorage|saveSettings|localStorage/);
    expect(picker).toContain("setRefreshNonce((value) => value + 1)");
  });
});
