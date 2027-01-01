import { readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  path.join(process.cwd(), "app/settings.tsx"),
  "utf8",
);
const file = ts.createSourceFile(
  "settings.tsx",
  source,
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.TSX,
);
const elements: ts.JsxElement[] = [];
function collect(node: ts.Node) {
  if (ts.isJsxElement(node)) elements.push(node);
  ts.forEachChild(node, collect);
}
collect(file);

function attribute(element: ts.JsxElement, name: string) {
  return element.openingElement.attributes.properties
    .find((item) => ts.isJsxAttribute(item) && item.name.getText(file) === name)
    ?.getText(file);
}

describe("compact grouped settings", () => {
  it("uses icons with a web and Android fallback, including sound selection", () => {
    const iconFile = ts.createSourceFile(
      "icon-symbol.tsx",
      readFileSync(
        path.join(process.cwd(), "components/ui/icon-symbol.tsx"),
        "utf8",
      ),
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    );
    const mappedNames = new Set<string>();
    function collectNames(node: ts.Node) {
      if (
        ts.isPropertyAssignment(node) &&
        (ts.isStringLiteral(node.name) || ts.isIdentifier(node.name))
      ) {
        mappedNames.add(node.name.text);
      }
      ts.forEachChild(node, collectNames);
    }
    collectNames(iconFile);
    const names = [
      ...source.matchAll(/<IconSymbol\b[^>]*?\bname="([^"]+)"/gs),
    ].map((match) => match[1]);
    expect(names).toContain("checkmark.circle.fill");
    for (const name of names) expect(mappedNames.has(name), name).toBe(true);
  });

  it("keeps rest time and units in one glass group without extra navigation", () => {
    const panels = elements.filter(
      (element) =>
        element.openingElement.tagName.getText(file) === "SettingsPanel",
    );
    // Appearance (app icon), language, training, data, about.
    expect(panels).toHaveLength(5);
    const appearance = panels[0];
    expect(attribute(appearance, "testID")).toContain("settings-appearance");
    expect(appearance.getText(file)).toContain(
      '<AppIconPicker variant="row" />',
    );
    const training = panels.find((panel) =>
      attribute(panel, "testID")?.includes("settings-training-group"),
    );
    expect(training).toBeDefined();
    const content = training!.getText(file);
    for (const marker of [
      "settings-rest-options",
      "settings-rest-timer-toggle",
      "settings-unit-options",
      "settings-training-divider",
      "chooseRest(seconds)",
      "chooseUnit(unit)",
      "StyleSheet.hairlineWidth",
      "!feedbackSettings.restTimerEnabled",
    ]) {
      expect(content).toContain(marker);
    }
    expect(content.match(/<SettingsPanel\b/g)).toHaveLength(1);
    expect(source).toContain("const restOptions = [30, 60, 90, 120, 180]");
    expect(source).toContain('["kg", "lbs"] as WeightUnit[]');
  });

  it("retains accessible one-tap controls and at least 44-point touch height", () => {
    const controls = elements.filter(
      (element) =>
        element.openingElement.tagName.getText(file) === "MotionPressable",
    );
    expect(controls.length).toBeGreaterThanOrEqual(10);
    for (const control of controls) {
      expect(attribute(control, "accessibilityRole")).toBeDefined();
      expect(attribute(control, "accessibilityLabel")).toBeDefined();
      const style = attribute(control, "style") ?? "";
      const height = Number(style.match(/minHeight:\s*(\d+)/)?.[1]);
      expect(height, attribute(control, "onPress")).toBeGreaterThanOrEqual(44);
      if (attribute(control, "disabled")) {
        expect(attribute(control, "accessibilityState")).toContain("disabled");
        expect(style).toContain("0.45");
      }
      if (attribute(control, "accessibilityRole")?.includes('"radio"')) {
        expect(attribute(control, "accessibilityState")).toMatch(
          /checked: (active|progressionSettings\.mode === mode)/,
        );
      }
    }
  });

  it("keeps sound themes, previews and advanced events in one compact glass group", () => {
    const panels = elements.filter(
      (element) =>
        element.openingElement.tagName.getText(file) === "SettingsPanel",
    );
    const sounds = panels.find((panel) =>
      attribute(panel, "testID")?.includes("settings-sound-group"),
    );
    expect(sounds).toBeDefined();
    const content = sounds!.getText(file);
    for (const marker of [
      "settings-sounds-toggle",
      "settings-haptics-toggle",
      "settings-sound-themes",
      '"silk", "bloom", "glass"',
      "settings-sound-preview-${theme}",
      "previewSound(theme)",
      "settings-sound-events",
      "soundSetComplete",
      "soundImprovement",
      "soundRestComplete",
      "soundWorkoutComplete",
      "soundRestInBackground",
      "hapticsEnabled",
      "settings-background-rest-sound",
    ]) {
      expect(content).toContain(marker);
    }
    expect(content).not.toContain("colors.gold");
    expect(content).not.toContain("goldBright");
  });

  it("keeps all languages and data actions, with readable supporting labels", () => {
    for (const language of ["de", "en", "pl"]) {
      expect(source).toContain(`value: "${language}"`);
    }
    for (const action of [
      "chooseLanguage(option.value)",
      "exportData()",
      "importData()",
      "onPress={clearData}",
      'router.push("/privacy" as Href)',
    ]) {
      expect(source).toContain(action);
    }
    expect(source).not.toMatch(/fontSize:\s*(?:10|11)\b/);
    expect(source).not.toContain("eyebrow={");
    expect(source).toContain('t("Training", "Training", "Trening")');
    expect(source).toContain('t("Wählen", "Select", "Wybierz")');
    expect(source).toContain('"Sounds & Haptik"');
    expect(source).toContain('"Sounds & haptics"');
    expect(source).toContain('"Dźwięki i haptyka"');
    expect(source).toContain('t("Erweitert", "Advanced", "Zaawansowane")');
  });
});
