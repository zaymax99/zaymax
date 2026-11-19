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

  it("puts the picker beside history and pauses shimmer while it is open", () => {
    const home = read("app/(tabs)/index.tsx");
    expect(home).toContain(
      "<AppIconPicker onVisibilityChange={setIconPickerOpen} />",
    );
    expect(home.indexOf("<AppIconPicker")).toBeLessThan(
      home.indexOf('label={t("Historie öffnen"'),
    );
    expect(home).toContain("<WebsiteShimmer animate={!iconPickerOpen} />");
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
