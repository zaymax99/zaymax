import { describe, expect, it } from "vitest";

import { findWeightRecords } from "../lib/personal-records";
import type {
  WorkoutHistoryEntry,
  WorkoutHistoryExercise,
} from "../lib/workouts";

const entry = (exercises: WorkoutHistoryExercise[]): WorkoutHistoryEntry => ({
  id: Math.random().toString(36),
  workoutId: "push",
  workoutTitle: "Push",
  completedAt: "2026-11-01T10:00:00Z",
  exercises,
});
const bench = (
  weights: (number | undefined)[],
  extra: Partial<WorkoutHistoryExercise> = {},
): WorkoutHistoryExercise => ({
  exerciseId: "bench",
  name: "Bankdrücken",
  sets: weights.map((weightKg, index) => ({
    setNumber: index + 1,
    reps: 8,
    weightKg,
  })),
  ...extra,
});

describe("findWeightRecords", () => {
  it("reports a heavier top set than any earlier session", () => {
    const history = [entry([bench([60, 60])]), entry([bench([62.5])])];
    expect(findWeightRecords(history, [bench([62.5, 65])])).toEqual([
      {
        exerciseId: "bench",
        name: "Bankdrücken",
        weightKg: 65,
        previousBestKg: 62.5,
      },
    ]);
  });

  it("ignores equal or lighter top sets", () => {
    const history = [entry([bench([65])])];
    expect(findWeightRecords(history, [bench([65])])).toEqual([]);
    expect(findWeightRecords(history, [bench([60])])).toEqual([]);
  });

  it("treats a first performance as a start, not a record", () => {
    expect(findWeightRecords([], [bench([40])])).toEqual([]);
    // Only bodyweight history: nothing to beat either.
    expect(
      findWeightRecords([entry([bench([undefined])])], [bench([10])]),
    ).toEqual([]);
  });

  it("matches renamed ids by name and skips skipped or unloaded work", () => {
    const history = [
      entry([bench([50], { exerciseId: "old-id", name: " bankdrücken " })]),
    ];
    expect(findWeightRecords(history, [bench([52.5])])).toHaveLength(1);
    expect(
      findWeightRecords(history, [bench([60], { skipped: true })]),
    ).toEqual([]);
    expect(findWeightRecords(history, [bench([undefined])])).toEqual([]);
  });

  it("does not let skipped history or unperformed draft sets set the bar", () => {
    const history = [
      entry([bench([100], { skipped: true })]),
      entry([
        {
          exerciseId: "bench",
          name: "Bankdrücken",
          sets: [
            { setNumber: 1, reps: 8, weightKg: 50 },
            { setNumber: 2, reps: 0, weightKg: 90 },
          ],
        },
      ]),
    ];
    expect(findWeightRecords(history, [bench([55])])).toEqual([
      expect.objectContaining({ weightKg: 55, previousBestKg: 50 }),
    ]);
  });

  it("compares in the displayed unit so conversions never fake a record", () => {
    const previous = 100 / 2.20462;
    const history = [entry([bench([previous])])];
    expect(
      findWeightRecords(history, [bench([previous + 1e-9])], "lbs"),
    ).toEqual([]);
  });
});
