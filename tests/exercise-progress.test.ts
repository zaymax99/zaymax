import { describe, expect, it } from "vitest";

import {
  buildExerciseProgressSeries,
  describeExerciseTrend,
  sparklinePoints,
  topSetWeightKg,
} from "../lib/exercise-progress";
import type {
  WorkoutHistoryEntry,
  WorkoutHistoryExercise,
} from "../lib/workouts";

function exercise(
  sets: [reps: number, weightKg?: number][],
  overrides: Partial<WorkoutHistoryExercise> = {},
): WorkoutHistoryExercise {
  return {
    exerciseId: "bench",
    name: "Bankdrücken",
    sets: sets.map(([reps, weightKg], index) => ({
      setNumber: index + 1,
      reps,
      weightKg,
    })),
    ...overrides,
  };
}

function entry(
  id: string,
  exercises: WorkoutHistoryExercise[],
): WorkoutHistoryEntry {
  return {
    id,
    workoutId: "push",
    workoutTitle: "Push",
    completedAt: `2026-09-${id.padStart(2, "0")}T18:00:00.000Z`,
    exercises,
  };
}

// Loaded history is newest-first.
const history = [
  entry("4", [
    exercise([
      [8, 50],
      [6, 52.5],
    ]),
  ]),
  entry("3", [exercise([[8, 45]], { skipped: true })]),
  entry("2", [
    exercise([
      [8, 45],
      [0, 60],
    ]),
  ]),
  entry("1", [exercise([[10, 40]])]),
];

describe("topSetWeightKg", () => {
  it("never plots cardio as weight even if a damaged record contains sets", () => {
    const cardio = exercise([[10, 100]], {
      kind: "cardio",
      cardio: { durationSeconds: 1200 },
    });
    expect(topSetWeightKg(cardio)).toBeUndefined();
    expect(buildExerciseProgressSeries([entry("1", [cardio])], cardio)).toEqual(
      [],
    );
    expect(
      buildExerciseProgressSeries(history, {
        exerciseId: "bench",
        kind: "cardio",
      }),
    ).toEqual([]);
  });
  it("uses the heaviest performed set", () => {
    expect(
      topSetWeightKg(
        exercise([
          [8, 40],
          [5, 47.5],
          [6, 45],
        ]),
      ),
    ).toBe(47.5);
  });

  it("ignores unperformed, unweighted and invalid sets", () => {
    expect(
      topSetWeightKg(
        exercise([
          [0, 100],
          [8, 0],
          [8, undefined],
          [8, Number.NaN],
          [Number.NaN, 90],
          [8, 30],
        ]),
      ),
    ).toBe(30);
    expect(topSetWeightKg(exercise([[10, undefined]]))).toBeUndefined();
    expect(topSetWeightKg(exercise([]))).toBeUndefined();
  });

  it("has no point for a skipped exercise", () => {
    expect(
      topSetWeightKg(exercise([[8, 50]], { skipped: true })),
    ).toBeUndefined();
  });
});

describe("buildExerciseProgressSeries", () => {
  it("returns top-set weights oldest to newest and skips skipped sessions", () => {
    const series = buildExerciseProgressSeries(history, {
      exerciseId: "bench",
    });
    expect(series.map((point) => [point.entryId, point.weightKg])).toEqual([
      ["1", 40],
      ["2", 45],
      ["4", 52.5],
    ]);
    expect(series[0].completedAt).toBe(history[3].completedAt);
  });

  it("matches renamed ids by normalized name", () => {
    const renamed = [
      entry("2", [exercise([[5, 60]], { exerciseId: "new-id" })]),
      entry("1", [
        exercise([[5, 55]], { exerciseId: "old-id", name: " bankdrücken " }),
      ]),
    ];
    expect(
      buildExerciseProgressSeries(renamed, {
        exerciseId: "new-id",
        name: "Bankdrücken",
      }).map((point) => point.weightKg),
    ).toEqual([55, 60]);
  });

  it("does not match other exercises or empty names", () => {
    const other = [
      entry("1", [exercise([[5, 100]], { exerciseId: "squat", name: "" })]),
    ];
    expect(
      buildExerciseProgressSeries(other, { exerciseId: "bench", name: "" }),
    ).toEqual([]);
  });

  it("cuts the series at a session and keeps only the latest points", () => {
    expect(
      buildExerciseProgressSeries(
        history,
        { exerciseId: "bench" },
        { untilEntryId: "2" },
      ).map((point) => point.weightKg),
    ).toEqual([40, 45]);
    expect(
      buildExerciseProgressSeries(
        history,
        { exerciseId: "bench" },
        { limit: 2 },
      ).map((point) => point.entryId),
    ).toEqual(["2", "4"]);
    expect(
      buildExerciseProgressSeries(
        history,
        { exerciseId: "bench" },
        { untilEntryId: "missing" },
      ),
    ).toEqual([]);
  });

  it("handles empty history and a single session", () => {
    expect(buildExerciseProgressSeries([], { exerciseId: "bench" })).toEqual(
      [],
    );
    expect(
      buildExerciseProgressSeries([history[3]], { exerciseId: "bench" }),
    ).toHaveLength(1);
  });

  it("uses the heavier value when an exercise appears twice in one session", () => {
    const doubled = [entry("1", [exercise([[5, 50]]), exercise([[5, 70]])])];
    expect(
      buildExerciseProgressSeries(doubled, { exerciseId: "bench" })[0].weightKg,
    ).toBe(70);
  });
});

describe("describeExerciseTrend", () => {
  it("describes the change from first to last", () => {
    expect(describeExerciseTrend([40, 45, 50])).toEqual({
      firstKg: 40,
      lastKg: 50,
      changeKg: 10,
      direction: "up",
    });
    expect(describeExerciseTrend([50, 47.5])?.direction).toBe("down");
    expect(describeExerciseTrend([50, 60, 50])?.direction).toBe("flat");
  });

  it("handles zero and one data point", () => {
    expect(describeExerciseTrend([])).toBeUndefined();
    expect(describeExerciseTrend([42])).toMatchObject({
      firstKg: 42,
      lastKg: 42,
      direction: "flat",
    });
  });
});

describe("sparklinePoints", () => {
  const box = { width: 64, height: 26, padding: 4 };

  it("returns nothing without values", () => {
    expect(sparklinePoints([], box)).toEqual([]);
  });

  it("places a single value as a dot at the right, vertically centered", () => {
    expect(sparklinePoints([50], box)).toEqual([{ x: 60, y: 13 }]);
  });

  it("spans the box and puts heavier weights higher", () => {
    const points = sparklinePoints([40, 50, 45], box);
    expect(points.map((point) => point.x)).toEqual([4, 32, 60]);
    expect(points[0].y).toBe(22);
    expect(points[1].y).toBe(4);
    expect(points[2].y).toBe(13);
  });

  it("draws a flat series on the middle line", () => {
    expect(
      sparklinePoints([50, 50], box).every((point) => point.y === 13),
    ).toBe(true);
  });
});
