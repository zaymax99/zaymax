import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const read = (file: string) =>
  readFileSync(path.join(process.cwd(), file), "utf8");

describe("rest dock while editing numbers", () => {
  it("hides on numeric focus and waits for the keyboard to finish closing", () => {
    const active = read("app/workout/active/[id].tsx");
    expect(active).toContain("hidden={editingNumbers}");
    expect(
      active.match(/onInputFocusChange=\{onInputFocusChange\}/g),
    ).toHaveLength(3);
    expect(active).toContain("onInputFocusChange(fieldId, true)");
    expect(active).toContain("onInputFocusChange(fieldId, false)");
    expect(active).not.toContain("keyboardOffset");
    expect(active).toContain(
      "const restDockBottom = Math.max(insets.bottom, 12)",
    );
    expect(active).toContain("restDockHeight + restDockBottom + 16");

    const hook = read("hooks/use-workout-input-editing.ts");
    expect(hook).toContain("useKeyboardState({ waitForDidHide: true })");
    expect(hook).toContain("focusedField.current !== fieldId");
    expect(hook).toContain("clearTimeout(blurTimeout.current)");
    const keyboard = read("hooks/use-keyboard-state.ts");
    expect(keyboard).toContain("waitForDidHide = false");
    expect(keyboard).toContain('Platform.OS === "ios" && !waitForDidHide');
    expect(keyboard).toContain('"keyboardDidHide"');
  });

  it("slides native glass offscreen and removes hidden touch and accessibility targets", () => {
    const dock = read("components/workout-rest-dock.tsx");
    expect(dock).toContain(
      "translateY: progress.value * (height + bottom + 40)",
    );
    expect(dock).not.toMatch(/opacity\s*:/);
    expect(dock).toContain('pointerEvents={hidden ? "none" : "box-none"}');
    expect(dock).toContain("accessibilityElementsHidden={hidden}");
    expect(dock).toContain('hidden ? "no-hide-descendants" : "auto"');
    expect(dock).toContain("if (!present && hidden) return null");
    expect(dock).toContain("if (reduceMotion)");
    expect(dock).toContain("cancelAnimation(progress)");
    expect(dock).toContain("request === revision.current");
  });

  it("keeps the countdown and its controls in the parent rather than the disposable dock", () => {
    const dock = read("components/workout-rest-dock.tsx");
    expect(dock).not.toContain("setInterval");
    expect(dock).not.toContain("saveActiveSession");
    expect(dock).not.toContain("pauseRest");
    const active = read("app/workout/active/[id].tsx");
    expect(active).toContain("time={timerText}");
    expect(active).toContain("running={timerRunning}");
    expect(active).toContain("onReset={resetRest}");
    expect(active).toContain("restSecondsRemaining(");
  });
});
