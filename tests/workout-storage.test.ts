import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  clearActiveSession,
  formatDateTime,
  loadActiveSession,
  loadWorkoutHistory,
  loadWorkouts,
} from "../lib/workouts";

const storage = vi.hoisted(() => ({
  getItem: vi.fn(),
  setItem: vi.fn(),
  removeItem: vi.fn(),
}));

vi.mock("@react-native-async-storage/async-storage", () => ({
  default: storage,
}));

describe("workout storage recovery", () => {
  beforeEach(() => {
    storage.getItem.mockReset();
    storage.removeItem.mockReset();
    storage.removeItem.mockResolvedValue(undefined);
  });

  it("keeps valid workouts when another stored entry is broken", async () => {
    storage.getItem.mockResolvedValue(
      JSON.stringify([
        {
          id: "push",
          title: "Push",
          exercises: [
            {
              id: "bench",
              name: "Brustpresse",
              sets: 3,
              reps: 10,
            },
          ],
          createdAt: "2026-08-26T18:00:00.000Z",
          updatedAt: "2026-08-26T18:00:00.000Z",
        },
        {
          id: "push",
          title: "Duplicate",
          exercises: [
            {
              id: "duplicate-exercise",
              name: "Should be ignored",
              sets: 1,
              reps: 1,
            },
          ],
          createdAt: "2026-08-26T17:00:00.000Z",
          updatedAt: "2026-08-26T17:00:00.000Z",
        },
        { id: "broken", title: "Broken", exercises: null },
      ]),
    );

    const workouts = await loadWorkouts();

    expect(workouts).toHaveLength(1);
    expect(workouts[0].id).toBe("push");
    expect(workouts[0].title).toBe("Push");
    expect(workouts[0].exercises[0].repsPerSet).toEqual([10, 10, 10]);
    expect(workouts[0].exercises[0].weightsPerSetKg).toEqual([
      null,
      null,
      null,
    ]);
  });

  it("ignores a damaged active session instead of throwing", async () => {
    storage.getItem.mockResolvedValue("{not-json");

    await expect(loadActiveSession()).resolves.toBeNull();
  });

  it("cancels a workout by removing only the active session", async () => {
    const session = {
      workoutId: "push",
      startedAt: "2026-08-26T18:00:00.000Z",
    };
    storage.getItem.mockResolvedValue(JSON.stringify(session));
    await clearActiveSession(session);

    expect(storage.removeItem).toHaveBeenCalledTimes(1);
    expect(storage.removeItem).toHaveBeenCalledWith("zaymax.active-session.v1");
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it("sanitizes recoverable active-session values", async () => {
    storage.getItem.mockResolvedValue(
      JSON.stringify({
        workoutId: "push",
        startedAt: "2026-08-26T18:00:00.000Z",
        completedSets: { bench: [true, "false"] },
        setValues: {
          bench: [
            { reps: 10, weightKg: 22.5 },
            { reps: "invalid", weightKg: 25 },
          ],
        },
        baselineSetValues: {},
        activeElapsedSeconds: 999999,
        restSeconds: 9999,
        restRemaining: -3,
        restEndsAt: "2026-08-26T18:01:30.000Z",
      }),
    );

    const session = await loadActiveSession();

    expect(session?.completedSets.bench).toEqual([true]);
    expect(session?.setValues.bench).toEqual([{ reps: 10, weightKg: 22.5 }]);
    expect(session?.restSeconds).toBe(600);
    expect(session?.restRemaining).toBe(0);
    expect(session?.activeElapsedSeconds).toBe(24 * 60 * 60);
    expect(session?.skippedExercises).toEqual({});
    expect(session?.restEndsAt).toBe("2026-08-26T18:01:30.000Z");
  });

  it("migrates old active sessions to zero foreground time", async () => {
    storage.getItem.mockResolvedValue(
      JSON.stringify({
        workoutId: "push",
        startedAt: "2026-08-26T18:00:00.000Z",
        completedSets: {},
        setValues: {},
        baselineSetValues: {},
        restSeconds: 90,
        restRemaining: 0,
      }),
    );

    await expect(loadActiveSession()).resolves.toMatchObject({
      activeElapsedSeconds: 0,
      skippedExercises: {},
    });
  });

  it("keeps checks and baselines attached to their original set when a damaged set is removed", async () => {
    storage.getItem.mockResolvedValue(
      JSON.stringify({
        workoutId: "push",
        startedAt: "2026-09-23T18:00:00.000Z",
        setValues: {
          bench: [
            { reps: 10, weightKg: 20 },
            { reps: "broken", weightKg: 30 },
            { reps: 8, weightKg: 40 },
          ],
        },
        baselineSetValues: {
          bench: [
            { reps: 9, weightKg: 19 },
            { reps: 7, weightKg: 29 },
            { reps: 6, weightKg: 39 },
          ],
        },
        completedSets: { bench: [false, true, false] },
      }),
    );
    const restored = await loadActiveSession();
    expect(restored?.setValues.bench).toEqual([
      { reps: 10, weightKg: 20 },
      { reps: 8, weightKg: 40 },
    ]);
    expect(restored?.completedSets.bench).toEqual([false, false]);
    expect(restored?.baselineSetValues.bench).toEqual([
      { reps: 9, weightKg: 19 },
      { reps: 6, weightKg: 39 },
    ]);
  });

  it("does not shift later baselines into a set whose own baseline is damaged", async () => {
    storage.getItem.mockResolvedValue(
      JSON.stringify({
        workoutId: "push",
        startedAt: "2026-09-23T18:00:00.000Z",
        setValues: {
          bench: [
            { reps: 10, weightKg: 20 },
            { reps: 8, weightKg: 40 },
          ],
        },
        baselineSetValues: { bench: [null, { reps: 6, weightKg: 39 }] },
        completedSets: { bench: [true, true] },
      }),
    );
    const restored = await loadActiveSession();
    expect(restored?.baselineSetValues.bench).toEqual([
      { reps: 10, weightKg: 20 },
      { reps: 6, weightKg: 39 },
    ]);
  });

  it("keeps only explicit skipped-exercise flags", async () => {
    storage.getItem.mockResolvedValue(
      JSON.stringify({
        workoutId: "push",
        startedAt: "2026-08-26T18:00:00.000Z",
        completedSets: {},
        skippedExercises: {
          bench: true,
          row: false,
          invalid: "true",
        },
        setValues: {},
        baselineSetValues: {},
        restSeconds: 90,
        restRemaining: 0,
      }),
    );

    await expect(loadActiveSession()).resolves.toMatchObject({
      skippedExercises: { bench: true },
    });
  });

  it("keeps valid history entries and safely formats bad dates", async () => {
    storage.getItem.mockResolvedValue(
      JSON.stringify([
        {
          id: "history-1",
          workoutId: "push",
          workoutTitle: "Push",
          completedAt: "2026-08-26T19:00:00.000Z",
          exercises: [],
        },
        { id: "broken" },
      ]),
    );

    await expect(loadWorkoutHistory()).resolves.toHaveLength(1);
    expect(formatDateTime("not-a-date")).toBe("—");
  });

  it("orders imported history by the actual completion instant, not its date spelling", async () => {
    storage.getItem.mockResolvedValue(
      JSON.stringify([
        {
          id: "older-offset",
          workoutId: "push",
          workoutTitle: "Push",
          completedAt: "2026-09-28T11:00:00+02:00",
          exercises: [],
        },
        {
          id: "newer-utc",
          workoutId: "push",
          workoutTitle: "Push",
          completedAt: "2026-09-28T10:00:00.000Z",
          exercises: [],
        },
        {
          id: "damaged-date",
          workoutId: "push",
          workoutTitle: "Push",
          completedAt: "not-a-date",
          exercises: [],
        },
      ]),
    );

    expect((await loadWorkoutHistory()).map((entry) => entry.id)).toEqual([
      "newer-utc",
      "older-offset",
      "damaged-date",
    ]);
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it("orders imported templates by update instants while retaining unreadable dates last", async () => {
    const workouts = [
      { id: "older-offset", updatedAt: "2026-09-28T11:00:00+02:00" },
      { id: "newer-utc", updatedAt: "2026-09-28T10:00:00.000Z" },
      { id: "damaged-date", updatedAt: "not-a-date" },
    ].map((entry) => ({
      ...entry,
      title: "Push",
      exercises: [{ id: "press", name: "Press", sets: 1, reps: 10 }],
    }));
    storage.getItem.mockResolvedValue(JSON.stringify(workouts));

    expect((await loadWorkouts()).map((workout) => workout.id)).toEqual([
      "newer-utc",
      "older-offset",
      "damaged-date",
    ]);
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it("preserves skipped exercises in workout history", async () => {
    storage.getItem.mockResolvedValue(
      JSON.stringify([
        {
          id: "history-skipped",
          workoutId: "push",
          workoutTitle: "Push",
          completedAt: "2026-08-26T19:00:00.000Z",
          exercises: [
            {
              exerciseId: "bench",
              name: "Brustpresse",
              skipped: true,
              sets: [],
            },
          ],
        },
      ]),
    );

    await expect(loadWorkoutHistory()).resolves.toMatchObject([
      {
        exercises: [
          {
            exerciseId: "bench",
            name: "Brustpresse",
            skipped: true,
            sets: [],
          },
        ],
      },
    ]);
  });
});
