import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearActiveSession,
  finalizeWorkoutStorage,
  getWorkoutDataGeneration,
  initializeActiveSession,
  runWorkoutDataTask,
  saveActiveSession,
  saveWorkoutHistory,
  saveWorkouts,
  WorkoutDataChangedError,
  type ActiveSession,
} from "../lib/workouts";

const storage = vi.hoisted(() => ({
  getItem: vi.fn(),
  setItem: vi.fn(),
  removeItem: vi.fn(),
  multiGet: vi.fn(),
  multiSet: vi.fn(),
  multiRemove: vi.fn(),
}));
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: storage,
}));

const session: ActiveSession = {
  workoutId: "push",
  startedAt: "2026-09-23T18:00:00Z",
  activeElapsedSeconds: 0,
  skippedExercises: {},
  setValues: {},
  baselineSetValues: {},
  completedSets: {},
  restSeconds: 90,
  restRemaining: 30,
};

beforeEach(async () => {
  await runWorkoutDataTask(async () => undefined, { replaceData: true });
  vi.resetAllMocks();
  storage.getItem.mockResolvedValue(JSON.stringify(session));
  storage.setItem.mockResolvedValue(undefined);
  storage.removeItem.mockResolvedValue(undefined);
  storage.multiGet.mockResolvedValue([]);
  storage.multiSet.mockResolvedValue(undefined);
  storage.multiRemove.mockResolvedValue(undefined);
});

describe("workout data replacement coordination", () => {
  it("waits for an in-flight write before deleting, then rejects an old queued timer write", async () => {
    const generation = getWorkoutDataGeneration();
    const saved = new Map<string, string>();
    let release!: () => void;
    const blocked = new Promise<void>((resolve) => {
      release = resolve;
    });
    storage.setItem.mockImplementationOnce(
      async (key: string, value: string) => {
        await blocked;
        saved.set(key, value);
      },
    );
    const firstWrite = saveActiveSession(session, generation);
    await Promise.resolve();
    const replacement = runWorkoutDataTask(
      async () => {
        expect(saved.has("zaymax.active-session.v1")).toBe(true);
        saved.clear();
      },
      { replaceData: true },
    );
    const staleWrite = saveActiveSession(
      { ...session, restRemaining: 0 },
      generation,
    );
    const staleExpectation = expect(staleWrite).rejects.toBeInstanceOf(
      WorkoutDataChangedError,
    );
    release();
    await firstWrite;
    await replacement;
    await staleExpectation;
    expect(saved.size).toBe(0);
    expect(storage.setItem).toHaveBeenCalledTimes(1);
  });

  it("rejects every stale workout writer before accessing storage", async () => {
    const oldGeneration = getWorkoutDataGeneration();
    await runWorkoutDataTask(async () => undefined, { replaceData: true });
    const writes = [
      saveWorkouts([], oldGeneration),
      saveActiveSession(session, oldGeneration),
      initializeActiveSession(session, null, oldGeneration),
      clearActiveSession(session, oldGeneration),
      saveWorkoutHistory([], oldGeneration),
      finalizeWorkoutStorage([], [], oldGeneration),
    ];
    const results = await Promise.allSettled(writes);
    for (const result of results) {
      expect(result.status).toBe("rejected");
      if (result.status === "rejected")
        expect(result.reason).toBeInstanceOf(WorkoutDataChangedError);
    }
    for (const method of Object.values(storage))
      expect(method).not.toHaveBeenCalled();
  });

  it("takes an export snapshot after prior writes but before later writes without invalidating screens", async () => {
    const saved = new Map<string, string>();
    storage.setItem.mockImplementation(async (key: string, value: string) => {
      saved.set(key, value);
    });
    const generation = getWorkoutDataGeneration();
    const first = saveActiveSession(session, generation);
    const snapshot = runWorkoutDataTask(async () =>
      saved.get("zaymax.active-session.v1"),
    );
    const second = saveActiveSession(
      { ...session, restRemaining: 0 },
      generation,
    );
    await first;
    expect(JSON.parse((await snapshot)!)).toEqual(session);
    await second;
    expect(
      JSON.parse(saved.get("zaymax.active-session.v1")!).restRemaining,
    ).toBe(0);
    expect(getWorkoutDataGeneration()).toBe(generation);
  });

  it("keeps old screens invalidated after a failed restore, but accepts newly loaded data", async () => {
    const generation = getWorkoutDataGeneration();
    await expect(
      runWorkoutDataTask(
        async () => {
          throw new Error("restore-failed");
        },
        { replaceData: true },
      ),
    ).rejects.toThrow("restore-failed");
    await expect(saveActiveSession(session, generation)).rejects.toBeInstanceOf(
      WorkoutDataChangedError,
    );
    await saveActiveSession(session, getWorkoutDataGeneration());
    expect(storage.setItem).toHaveBeenCalledTimes(1);
  });

  it("continues after an ordinary write failure and serializes immutable call-time snapshots", async () => {
    storage.setItem.mockRejectedValueOnce(new Error("storage-failed"));
    const first = saveActiveSession(session);
    const draft = { ...session, restRemaining: 12 };
    const second = saveActiveSession(draft);
    draft.restRemaining = 99;
    await expect(first).rejects.toThrow("storage-failed");
    await second;
    expect(JSON.parse(storage.setItem.mock.lastCall![1]).restRemaining).toBe(
      12,
    );
  });
});
