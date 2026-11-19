import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const read = (file: string) =>
  readFileSync(path.join(process.cwd(), file), "utf8");

describe("removal of the optional payment feature", () => {
  it("keeps the website, history and settings without a support button", () => {
    const home = read("app/(tabs)/index.tsx");
    expect(home).toContain("<WebsiteShimmer");
    expect(read("components/website-shimmer.tsx")).toContain(
      'testID="home-website-watermark"',
    );
    expect(read("components/website-shimmer.tsx")).toContain("zaymax.net");
    expect(home).toContain('label={t("Historie öffnen", "Open history")}');
    expect(home).toContain(
      'label={t("Einstellungen öffnen", "Open settings")}',
    );
    expect(home).not.toMatch(/SupportZaymax|support-zaymax|buy\.stripe\.com/);
  });

  it("removes checkout and its dedicated animation components", () => {
    for (const file of [
      "components/support-zaymax.tsx",
      "components/support-sparkle.tsx",
      "components/support-orbit.tsx",
      "lib/support-link.ts",
    ]) {
      expect(existsSync(path.join(process.cwd(), file)), file).toBe(false);
    }
  });

  it("no longer describes a payment feature in the privacy screen", () => {
    expect(read("app/privacy.tsx")).not.toMatch(
      /stripe|FREIWILLIGE UNTERSTÜTZUNG|OPTIONAL SUPPORT|DOBROWOLNE WSPARCIE/i,
    );
  });
});
