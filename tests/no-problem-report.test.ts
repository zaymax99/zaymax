import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();

describe("removal of in-app problem reports", () => {
  it("removes the report sheet and its formatting and sharing helpers", () => {
    for (const file of [
      "components/support-report-button.tsx",
      "lib/support-report.ts",
      "lib/support-report-platform.ts",
    ]) {
      expect(existsSync(path.join(root, file)), file).toBe(false);
    }
  });

  it("leaves no report entry point, implementation, or translated labels in app code", () => {
    for (const directory of ["app", "components", "lib"]) {
      for (const entry of readdirSync(path.join(root, directory), {
        recursive: true,
        withFileTypes: true,
      })) {
        if (!entry.isFile() || !/\.[cm]?[jt]sx?$/.test(entry.name)) continue;
        const file = path.join(entry.parentPath, entry.name);
        expect(readFileSync(file, "utf8"), path.relative(root, file)).not.toMatch(
          /support-report|SupportReport|SUPPORT_DESCRIPTION_LIMIT|getSupportMetadata|Problem melden|Report a problem|Zgłoś problem/,
        );
      }
    }
  });

  it("retains privacy navigation and local deletion", () => {
    const settings = readFileSync(path.join(root, "app/settings.tsx"), "utf8");
    expect(settings).toContain('testID="settings-privacy-action"');
    expect(settings).toContain('router.push("/privacy" as Href)');
    expect(settings).toContain('testID="settings-delete-action"');
    expect(settings).toContain("onPress={clearData}");
    expect(settings).toContain('key.startsWith("zaymax.")');
    expect(settings).toContain("await AsyncStorage.multiRemove(zaymaxKeys)");
  });
});
