import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createActiveCardioValue,
  elapsedCardioSeconds,
  finishCardio,
  formatCardioValues,
  isPerformedCardio,
  normalizeCardioRecord,
  normalizeCardioGoals,
  parseCardioInput,
  pauseCardio,
  startCardio,
  validCardioValues,
} from "../lib/cardio";
import {
  loadActiveSession,
  loadWorkoutHistory,
  loadWorkouts,
  restoreExerciseSetValues,
  saveActiveSession,
  saveWorkoutHistory,
  saveWorkouts,
  setValuesForExercise,
  type ActiveSession,
  type Exercise,
  type Workout,
  type WorkoutHistoryEntry,
} from "../lib/workouts";
import { isValidBackupValue } from "../lib/backup-validation";
import {
  calculateTrainingStreak,
  createTrainingStreakPlan,
} from "../lib/training-streaks";
import {
  findLastPerformedCardio,
  findLastPerformedSet,
  withHistorySummary,
} from "../lib/workout-history";
import { normalizeExerciseForSave } from "../lib/workout-editor";
import { workoutCardSummary } from "../lib/workout-card-summary";
import { createWorkoutDuplicate } from "../lib/workout-duplication";

it("keeps restored cardio goals separate from a running or completed performance", () => {
  expect(
    normalizeCardioGoals({
      run: {
        durationSeconds: 600,
        distanceKm: 1,
        startedAt: "2026-01-01T10:00:00Z",
        completed: true,
      },
    }),
  ).toEqual({
    run: {
      durationSeconds: 600,
      distanceKm: 1,
      inclinePercent: undefined,
      speedKmh: undefined,
    },
  });
});

const memory = vi.hoisted(() => new Map<string, string>());
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: async (key: string) => memory.get(key) ?? null,
    setItem: async (key: string, value: string) => {
      memory.set(key, value);
    },
  },
}));
const cardio: Exercise = {
  id: "run",
  name: "Laufband",
  kind: "cardio",
  cardio: { durationSeconds: 1200, distanceKm: 2.4, inclinePercent: 5 },
  sets: 3,
  reps: 10,
  repsPerSet: [10, 10, 10],
  weightsPerSetKg: [null, null, null],
};
const strength: Exercise = {
  ...cardio,
  id: "bench",
  kind: undefined,
  cardio: undefined,
};
const workout: Workout = {
  id: "w",
  title: "Gemischt",
  exercises: [strength, cardio],
  createdAt: "2026-12-03T10:00:00Z",
  updatedAt: "2026-12-03T10:00:00Z",
};
const session: ActiveSession = {
  workoutId: "w",
  startedAt: "2026-12-03T10:00:00Z",
  activeElapsedSeconds: 0,
  skippedExercises: {},
  setValues: {},
  baselineSetValues: {},
  completedSets: {},
  restSeconds: 90,
  restRemaining: 0,
  cardioValues: {
    run: {
      durationSeconds: 30,
      distanceKm: 2.4,
      inclinePercent: 5,
      startedAt: "2026-12-03T10:00:30Z",
    },
  },
};
const history: WorkoutHistoryEntry = {
  id: "h",
  workoutId: "w",
  workoutTitle: "Gemischt",
  startedAt: "2026-12-03T10:00:00Z",
  completedAt: "2026-12-03T10:25:00Z",
  exercises: [
    {
      exerciseId: "run",
      name: "Laufband",
      kind: "cardio",
      sets: [],
      cardio: { durationSeconds: 1200, distanceKm: 2.4, inclinePercent: 5 },
    },
  ],
};
beforeEach(() => memory.clear());

describe("cardio timer and input", () => {
  it("does not mark planned targets as performed", () => {
    expect(createActiveCardioValue(cardio)).toEqual({
      durationSeconds: 0,
      inclinePercent: 5,
      speedKmh: undefined,
    });
    expect(isPerformedCardio(createActiveCardioValue(cardio))).toBe(false);
  });
  it("uses wall clock time after background suspension and app restart", () => {
    const start = Date.parse("2026-12-03T10:00:00Z");
    const value = startCardio({ durationSeconds: 30 }, start);
    const restored = normalizeCardioRecord(
      JSON.parse(JSON.stringify({ run: value })),
    ).run;
    expect(elapsedCardioSeconds(restored, start + 300000)).toBe(330);
    const paused = pauseCardio(restored, start + 300000);
    expect(elapsedCardioSeconds(paused, start + 900000)).toBe(330);
    expect(
      finishCardio(startCardio(paused, start + 900000), start + 960000),
    ).toMatchObject({
      durationSeconds: 390,
      completed: true,
      startedAt: undefined,
    });
  });
  it("is idempotent on start and finish and never grants empty completion", () => {
    const running = startCardio({ durationSeconds: 0 }, 100000);
    expect(startCardio(running, 101000)).toBe(running);
    expect(finishCardio(running, 100000).completed).toBe(false);
    const done = finishCardio(running, 102000);
    expect(finishCardio(done, 900000).durationSeconds).toBe(2);
  });
  it("bounds damaged and future timer state", () => {
    expect(
      elapsedCardioSeconds({ durationSeconds: 30, startedAt: "invalid" }),
    ).toBe(30);
    expect(
      elapsedCardioSeconds(
        { durationSeconds: 30, startedAt: "2099-01-01" },
        100000,
      ),
    ).toBe(30);
    expect(
      elapsedCardioSeconds(
        { durationSeconds: 30, startedAt: "2026-01-01" },
        Date.parse("2026-12-03"),
      ),
    ).toBe(86400);
  });
  it("supports clearing optional fields, decimal commas and rejects invalid input", () => {
    expect(parseCardioInput("", true)).toBeUndefined();
    expect(parseCardioInput("")).toBe(0);
    expect(parseCardioInput("2,4", true)).toBe(2.4);
    expect(parseCardioInput("2,5", false, 60)).toBe(150);
    expect(Number.isNaN(parseCardioInput("2,4,5"))).toBe(true);
    expect(validCardioValues({ durationSeconds: NaN })).toBe(false);
    expect(validCardioValues({ durationSeconds: 60, distanceKm: -1 })).toBe(
      false,
    );
    expect(
      validCardioValues({ durationSeconds: 60, inclinePercent: 101 }),
    ).toBe(false);
    expect(validCardioValues({ durationSeconds: 60, speedKmh: 61 })).toBe(
      false,
    );
    expect(validCardioValues({ durationSeconds: 60, speedKmh: 9.5 })).toBe(
      true,
    );
    expect(validCardioValues({ durationSeconds: 0 })).toBe(true);
  });
  it("accepts typed speed with a decimal comma and keeps it optional", () => {
    expect(parseCardioInput("9,5", true)).toBe(9.5);
    expect(parseCardioInput("", true)).toBeUndefined();
    expect(Number.isNaN(parseCardioInput("9,5,1"))).toBe(true);
  });
  it("formats localized optional metrics without made-up zeroes", () => {
    expect(
      formatCardioValues(
        {
          durationSeconds: 1200,
          distanceKm: 2.4,
          speedKmh: 9.5,
          inclinePercent: 5,
        },
        "de-DE",
      ),
    ).toBe("20:00 min · 2,4 km · 9,5 km/h · 5 %");
    expect(formatCardioValues({ durationSeconds: 30 })).toBe("0:30 min");
  });
});

describe("cardio persistence, summaries and streaks", () => {
  it("round-trips mixed plans while retaining legacy strength", async () => {
    await saveWorkouts([workout]);
    const loaded = (await loadWorkouts())[0];
    expect(loaded.exercises[1]).toEqual(cardio);
    expect(loaded.exercises[0].kind).toBeUndefined();
    expect(setValuesForExercise(loaded.exercises[1])).toEqual([]);
    expect(
      restoreExerciseSetValues(cardio, [{ reps: 10, weightKg: 20 }]),
    ).toEqual([]);
    expect(setValuesForExercise(loaded.exercises[0])).toHaveLength(3);
  });
  it("persists running and paused cardio sessions across resume", async () => {
    memory.set("zaymax.active-session.v1", JSON.stringify(session));
    await saveActiveSession(session);
    const loaded = await loadActiveSession();
    expect(loaded?.cardioValues).toEqual({
      run: { ...session.cardioValues!.run, completed: false },
    });
    expect(
      elapsedCardioSeconds(
        loaded!.cardioValues!.run,
        Date.parse("2026-12-03T10:05:00Z"),
      ),
    ).toBe(300);
  });
  it("retains cardio history and separates strength volume from duration", async () => {
    const mixed = {
      ...history,
      exercises: [
        ...history.exercises,
        {
          exerciseId: "bench",
          name: "Bench",
          sets: [{ setNumber: 1, reps: 10, weightKg: 50 }],
        },
      ],
    };
    await saveWorkoutHistory([mixed]);
    const loaded = (await loadWorkoutHistory())[0];
    expect(loaded.exercises[0].cardio).toEqual(history.exercises[0].cardio);
    expect(withHistorySummary(loaded)).toMatchObject({
      completedSetCount: 1,
      totalVolumeKg: 500,
      completedCardioCount: 1,
      cardioDurationSeconds: 1200,
      cardioDistanceKm: 2.4,
    });
  });
  it("keeps previous cardio performance separate from same-name strength", () => {
    const newerStrength = {
      ...history,
      exercises: [
        {
          exerciseId: "other",
          name: "Laufband",
          sets: [{ setNumber: 1, reps: 20 }],
        },
      ],
    };
    expect(
      findLastPerformedCardio([newerStrength, history], "w", cardio),
    ).toEqual(history.exercises[0].cardio);
    expect(findLastPerformedSet([history], "w", cardio, 1)).toBeUndefined();
    const skipped = {
      ...history,
      exercises: [{ ...history.exercises[0], skipped: true }],
    };
    expect(findLastPerformedCardio([skipped], "w", cardio)).toBeUndefined();
  });
  it("counts completed cardio for streaks but not skipped, empty or merely planned entries", () => {
    const plan = createTrainingStreakPlan(
      ["thursday"],
      new Date("2026-12-03T00:00:00"),
    );
    const now = new Date("2026-12-03T23:00:00");
    expect(calculateTrainingStreak([history], plan, now).current).toBe(1);
    for (const patch of [
      { skipped: true },
      { cardio: undefined },
      { cardio: { durationSeconds: 0 } },
    ]) {
      expect(
        calculateTrainingStreak(
          [{ ...history, exercises: [{ ...history.exercises[0], ...patch }] }],
          plan,
          now,
        ).current,
      ).toBe(0);
    }
  });
  it("duplicates cardio configuration without sharing references or strength-set counts", () => {
    const copy = createWorkoutDuplicate(workout, [workout], "de", () => "new");
    expect(copy.exercises[1].cardio).toEqual(cardio.cardio);
    expect(copy.exercises[1].cardio).not.toBe(cardio.cardio);
    expect(workoutCardSummary(copy.exercises, "de")).toBe(
      "2 Übungen · 3 Sätze · 1 Cardio",
    );
    expect(workoutCardSummary([cardio], "de")).toBe("1 Übung · 1 Cardio");
    expect(normalizeExerciseForSave(cardio).cardio).toEqual(cardio.cardio);
  });
  it("accepts cardio backup data and rejects invalid quantities or clocks", () => {
    const key = "zaymax.workouts.builder.v1";
    expect(isValidBackupValue(key, JSON.stringify([workout]))).toBe(true);
    expect(
      isValidBackupValue("zaymax.active-session.v1", JSON.stringify(session)),
    ).toBe(true);
    expect(
      isValidBackupValue(
        "zaymax.workout-history.v1",
        JSON.stringify([history]),
      ),
    ).toBe(true);
    for (const values of [
      { durationSeconds: -1 },
      { durationSeconds: 60, distanceKm: "2" },
      { durationSeconds: 60, inclinePercent: 101 },
      { durationSeconds: 60, speedKmh: 61 },
    ]) {
      expect(
        isValidBackupValue(
          key,
          JSON.stringify([
            { ...workout, exercises: [{ ...cardio, cardio: values }] },
          ]),
        ),
      ).toBe(false);
    }
    expect(
      isValidBackupValue(
        "zaymax.active-session.v1",
        JSON.stringify({
          ...session,
          cardioValues: { run: { durationSeconds: 1, startedAt: "bad" } },
        }),
      ),
    ).toBe(false);
  });
});
