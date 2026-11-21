import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { workoutCardSummary } from "../lib/workout-card-summary";
import { ZAYMAX_DESIGN } from "../constants/zaymax-design";

describe("compact workout cards", () => {
  it.each([
    ["de", "3 Übungen · 9 Sätze"],
    ["en", "3 exercises · 9 sets"],
    ["pl", "3 ćwiczenia · 9 serii"],
  ] as const)("counts the whole plan in %s", (language, expected) => {
    const exercises = [{ sets: 3 }, { sets: 4 }, { sets: 2 }];
    expect(workoutCardSummary(exercises, language)).toBe(expected);
    expect(exercises).toEqual([{ sets: 3 }, { sets: 4 }, { sets: 2 }]);
  });

  it.each([
    ["de", "1 Übung · 1 Satz", "0 Übungen · 0 Sätze"],
    ["en", "1 exercise · 1 set", "0 exercises · 0 sets"],
    ["pl", "1 ćwiczenie · 1 seria", "0 ćwiczeń · 0 serii"],
  ] as const)(
    "handles empty and singular plans in %s",
    (language, one, none) => {
      expect(workoutCardSummary([{ sets: 1 }], language)).toBe(one);
      expect(workoutCardSummary([], language)).toBe(none);
    },
  );

  it.each([
    [2, "serie"],
    [4, "serie"],
    [5, "serii"],
    [12, "serii"],
    [14, "serii"],
    [22, "serie"],
    [24, "serie"],
    [25, "serii"],
  ])("uses the correct Polish plural for %i sets", (sets, word) => {
    expect(workoutCardSummary([{ sets: Number(sets) }], "pl")).toBe(
      `1 ćwiczenie · ${sets} ${word}`,
    );
  });

  it("keeps per-set values out of the home summary without changing the workout editor", () => {
    const home = readFileSync(
      path.join(process.cwd(), "app/(tabs)/index.tsx"),
      "utf8",
    );
    expect(home).toContain("workoutCardSummary(workout.exercises, language)");
    expect(home).not.toContain("exerciseSummary(");
    expect(home).toContain('testID="home-training-card"');
    expect(home).toContain('testID="home-plan-list"');
    // Primary focus action, compact plan rows and 44pt inline row actions.
    expect(home).toContain("minHeight: 54");
    expect(home).toContain("minHeight: 64");
    expect(home).toContain("minHeight: 44");
    expect(home).toContain("onPress={onToggleExpanded}");
    expect(home).toContain("onPress={onEdit}");
    expect(home).toContain("onPress={onStart}");
    expect(home).toContain("onPress={onToggleLock}");
    expect(home).toContain("onPress={onDelete}");
    const editor = readFileSync(
      path.join(process.cwd(), "app/workout/[id].tsx"),
      "utf8",
    );
    expect(editor).toContain("repsPerSet");
    expect(editor).toContain("weightsPerSetKg");
  });

  it("keeps captions readable and small headings less widely spaced", () => {
    expect(ZAYMAX_DESIGN.typography.caption.fontSize).toBeGreaterThanOrEqual(
      13,
    );
    expect(ZAYMAX_DESIGN.typography.eyebrow.fontSize).toBeGreaterThanOrEqual(
      11,
    );
    expect(ZAYMAX_DESIGN.typography.eyebrow.letterSpacing).toBeLessThanOrEqual(
      0.8,
    );
  });
});
