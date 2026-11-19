import { describe, expect, it } from "vitest";
import {
  findLastPerformedSet,
  formatHistoryVolume,
  withHistorySummary,
} from "../lib/workout-history";
import type { WorkoutHistoryEntry } from "../lib/workouts";

const legacy: WorkoutHistoryEntry = {
  id: "h",
  workoutId: "w",
  workoutTitle: "Plan",
  completedAt: "2026-08-28T12:00:00Z",
  exercises: [
    {
      exerciseId: "e",
      name: "Press",
      sets: [
        { setNumber: 1, reps: 10, weightKg: 20.25, repsGain: 1 },
        {
          setNumber: 2,
          reps: 8,
          weightKg: 30.15,
          repsPersonalBest: true,
          weightPersonalBest: true,
        },
        { setNumber: 3, reps: 12 },
      ],
    },
  ],
};

describe("legacy history summaries", () => {
  it("finds the last performed set across skipped and partially completed sessions", () => {
    const recent: WorkoutHistoryEntry = {
      ...legacy,
      id: "recent",
      exercises: [
        { exerciseId: "e", name: "Press", sets: [{ setNumber: 1, reps: 11 }] },
      ],
    };
    const skipped: WorkoutHistoryEntry = {
      ...legacy,
      id: "skipped",
      exercises: [{ ...legacy.exercises[0], skipped: true }],
    };
    const history = [skipped, recent, legacy];
    expect(
      findLastPerformedSet(history, "w", { id: "e", name: "Press" }, 1)?.reps,
    ).toBe(11);
    expect(
      findLastPerformedSet(history, "w", { id: "e", name: "Press" }, 2)?.reps,
    ).toBe(8);
    expect(
      findLastPerformedSet(history, "other", { id: "e", name: "Press" }, 1),
    ).toBeUndefined();
    expect(
      findLastPerformedSet(history, "w", { id: "e", name: "Press" }, 4),
    ).toBeUndefined();
  });

  it("prefers the exact exercise id over an earlier identically named exercise", () => {
    const entry = {
      ...legacy,
      exercises: [
        {
          exerciseId: "different",
          name: "Press",
          sets: [{ setNumber: 1, reps: 99 }],
        },
        ...legacy.exercises,
      ],
    };
    expect(
      findLastPerformedSet([entry], "w", { id: "e", name: "Press" }, 1)?.reps,
    ).toBe(10);
    expect(
      findLastPerformedSet(
        [legacy],
        "w",
        { id: "recreated", name: "  PRESS " },
        1,
      )?.reps,
    ).toBe(10);
  });

  it.each([0, -1, Number.NaN])(
    "ignores a legacy unperformed set with %s repetitions when finding the last performance",
    (reps) => {
      const unperformed: WorkoutHistoryEntry = {
        ...legacy,
        id: "unperformed",
        exercises: [
          {
            exerciseId: "e",
            name: "Press",
            sets: [{ setNumber: 1, reps, weightKg: 100 }],
          },
        ],
      };
      expect(
        findLastPerformedSet(
          [unperformed, legacy],
          "w",
          { id: "e", name: "Press" },
          1,
        ),
      ).toEqual(legacy.exercises[0].sets[0]);
      expect(
        findLastPerformedSet([unperformed], "w", { id: "e", name: "Press" }, 1),
      ).toBeUndefined();
    },
  );

  it("does not credit legacy zero-repetition sets or their saved badges in derived totals", () => {
    const entry: WorkoutHistoryEntry = {
      ...legacy,
      exercises: [
        {
          ...legacy.exercises[0],
          sets: [
            ...legacy.exercises[0].sets,
            {
              setNumber: 4,
              reps: 0,
              weightKg: 100,
              weightGainKg: 20,
              weightPersonalBest: true,
            },
          ],
        },
      ],
    };
    expect(withHistorySummary(entry)).toMatchObject({
      totalVolumeKg: 443.7,
      completedSetCount: 3,
      improvementCount: 1,
      personalBestCount: 2,
    });
    expect(entry.exercises[0].sets).toHaveLength(4);
  });

  it("derives totals from recorded sets without changing saved history", () => {
    const result = withHistorySummary(legacy);
    expect(result.totalVolumeKg).toBe(443.7);
    expect(result.completedSetCount).toBe(3);
    expect(result.improvementCount).toBe(1);
    expect(result.personalBestCount).toBe(2);
    expect(legacy.totalVolumeKg).toBeUndefined();
  });
  it("keeps explicit summaries including zero", () => {
    const result = withHistorySummary({
      ...legacy,
      totalVolumeKg: 0,
      completedSetCount: 0,
      improvementCount: 0,
      personalBestCount: 0,
    });
    expect(result.totalVolumeKg).toBe(0);
    expect(result.completedSetCount).toBe(0);
    expect(result.improvementCount).toBe(0);
    expect(result.personalBestCount).toBe(0);
  });
  it("does not count skipped exercises", () => {
    const result = withHistorySummary({
      ...legacy,
      exercises: legacy.exercises.map((e) => ({ ...e, skipped: true })),
    });
    expect(result.totalVolumeKg).toBe(0);
    expect(result.completedSetCount).toBe(0);
  });
  it.each([
    ["de-DE", "11.353,25"],
    ["en-US", "11,353.25"],
    ["pl-PL", "11 353,25"],
  ])("formats full volume for %s", (locale, expected) => {
    expect(formatHistoryVolume(11353.25, locale)).toBe(expected);
  });
});
