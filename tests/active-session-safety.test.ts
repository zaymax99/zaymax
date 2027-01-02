import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const activeSource = readFileSync(
  join(process.cwd(), "app", "workout", "active", "[id].tsx"),
  "utf8",
);
const holdCompleteSource = readFileSync(
  join(process.cwd(), "components", "hold-complete-set-button.tsx"),
  "utf8",
);
const homeSource = readFileSync(
  join(process.cwd(), "app", "(tabs)", "index.tsx"),
  "utf8",
);
const motionSource = readFileSync(
  join(process.cwd(), "components", "motion-presets.ts"),
  "utf8",
);

describe("active workout session safety", () => {
  it("uses the shared write order and captures the data generation for session writes", () => {
    expect(activeSource).not.toContain("sessionWriteQueue");
    expect(activeSource).toContain("runWorkoutDataTask(");
    expect(activeSource).toContain(
      "saveActiveSession(session, expectedGeneration)",
    );
    expect(activeSource).toContain(
      "clearActiveSession(activeSession, expectedGeneration)",
    );
    expect(activeSource).toContain(
      "initializeActiveSession(initial, existing, expectedGeneration)",
    );
    expect(activeSource).toContain(
      "if (!session || finishingRef.current || abortingRef.current) return;",
    );
  });

  it("redirects deep links and home actions to an existing active workout", () => {
    expect(activeSource).toContain(
      "existing?.workoutId && existing.workoutId !== id",
    );
    expect(homeSource).toContain(
      "activeWorkoutId && activeWorkoutId !== workout.id",
    );
    expect(homeSource).toContain("showActiveWorkoutAlert(workout)");
  });

  it("lets a restored workout return home when no navigation history exists", () => {
    expect(activeSource).toMatch(
      /if \(router\.canGoBack\(\)\)\s*\{\s*router\.back\(\);\s*\} else \{\s*router\.replace\("\/"\);\s*\}/,
    );
  });

  it("animates only the focused exercise and respects reduced motion", () => {
    expect(activeSource).not.toContain('className="mt-3 bg-surface p-4"');
    // Focus content slides in the direction of travel; slideIn() returns
    // undefined (no animation) when reduce motion is on.
    expect(activeSource).toMatch(
      /testID="active-focus"\s*entering=\{slideIn\(slideDirection\.current, reduceMotion\)\}/,
    );
    expect(motionSource).toMatch(
      /export function slideIn\([^)]*\) \{\s*if \(reduceMotion\) return undefined;/,
    );
    // The focused exercise is keyed so switching exercises re-enters cleanly.
    expect(activeSource).toMatch(
      /key=\{focusExercise\.id\}\s*testID="active-focus"/,
    );
  });

  it("retains at least 44-point touch targets for the focus set controls", () => {
    // One large hold-to-complete control for the focused set.
    expect(activeSource).toMatch(
      /testID="active-complete-set"\s*accessibilityRole="checkbox"/,
    );
    expect(holdCompleteSource).toMatch(/minHeight: (4[4-9]|[5-9]\d)/);
    expect(holdCompleteSource).toContain("HOLD_COMPLETE_MS = 1000");
    // Quiet actions ("Satz entfernen", "Heute auslassen") and the +/- steppers.
    expect(activeSource).toMatch(
      /function QuietAction[\s\S]*?minHeight: 44,/,
    );
    expect(activeSource).toMatch(
      /const stepButton[\s\S]*?width: 44,\s*height: 44,/,
    );
    expect(activeSource).toMatch(
      /function ExerciseStepButton[\s\S]*?width: 44,\s*height: 44,/,
    );
  });

  it("keeps the set chips and the inline add-set chip at 44-point targets", () => {
    // Set chips and the inline "add set" chip must reach 44pt including hitSlop.
    const chips = activeSource.slice(
      activeSource.indexOf('testID="active-set-chips"'),
      activeSource.indexOf('testID="active-complete-set"'),
    );
    // The slice ends inside the next button's opening tag; keep only chips.
    const pressables = chips
      .split("<MotionPressable")
      .slice(1)
      .filter((pressable) => pressable.includes("width:"));
    expect(pressables.length).toBeGreaterThanOrEqual(2);
    for (const pressable of pressables) {
      const [, width, height] =
        pressable.match(/width: (\d+),\s*height: (\d+),/) ?? [];
      const size = Math.min(Number(width), Number(height));
      const slop = Number(pressable.match(/hitSlop=\{(\d+)\}/)?.[1] ?? 0);
      expect(size + 2 * slop).toBeGreaterThanOrEqual(44);
    }
  });
});
