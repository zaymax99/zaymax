import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  deleteWorkout,
  duplicateWorkout,
  finalizeCompletedWorkout,
  getWorkoutDataGeneration,
  runWorkoutDataTask,
  toggleWorkoutLock,
  upsertWorkout,
  WorkoutDataChangedError,
  type Workout,
  type WorkoutHistoryEntry,
} from "../lib/workouts";

const api = vi.hoisted(() => ({
  getItem: vi.fn(),
  setItem: vi.fn(),
  multiGet: vi.fn(),
  multiSet: vi.fn(),
  removeItem: vi.fn(),
  multiRemove: vi.fn(),
}));
vi.mock("@react-native-async-storage/async-storage", () => ({ default: api }));
const templatesKey = "zaymax.workouts.builder.v1";
const sessionKey = "zaymax.active-session.v1";
const historyKey = "zaymax.workout-history.v1";
const template: Workout = {
  id: "push",
  title: "Push",
  createdAt: "2026-09-01T12:00:00Z",
  updatedAt: "2026-09-02T12:00:00Z",
  completedAt: "2026-09-03T12:00:00Z",
  exercises: [
    {
      id: "press",
      name: "Press",
      sets: 1,
      reps: 10,
      repsPerSet: [10],
      weightKg: 20,
      weightsPerSetKg: [20],
    },
  ],
};
const legacy = {
  ...template,
  id: "legacy",
  unknown: { keep: true },
  exercises: [
    {
      ...template.exercises[0],
      id: "old",
      reps: 1000,
      repsPerSet: [1000],
      weightKg: 99999,
      weightsPerSetKg: [99999],
    },
  ],
};
const active = { workoutId: template.id, startedAt: "2026-09-23T12:00:00Z" };
const entry: WorkoutHistoryEntry = {
  id: "done",
  workoutId: template.id,
  workoutTitle: template.title,
  startedAt: active.startedAt,
  completedAt: "2026-09-23T13:00:00Z",
  exercises: [],
};
let saved: Map<string, string>;
const read = () => JSON.parse(saved.get(templatesKey)!) as Workout[];

beforeEach(async () => {
  await runWorkoutDataTask(async () => undefined, { replaceData: true });
  vi.resetAllMocks();
  saved = new Map([[templatesKey, JSON.stringify([template, legacy])]]);
  api.getItem.mockImplementation(async (key: string) => saved.get(key) ?? null);
  api.setItem.mockImplementation(async (key: string, value: string) => {
    saved.set(key, value);
  });
  api.multiGet.mockImplementation(async (keys: string[]) =>
    keys.map((key) => [key, saved.get(key) ?? null]),
  );
  api.multiSet.mockImplementation(async (entries: [string, string][]) => {
    for (const [key, value] of entries) saved.set(key, value);
  });
  api.removeItem.mockImplementation(async (key: string) => {
    saved.delete(key);
  });
  api.multiRemove.mockImplementation(async (keys: string[]) => {
    for (const key of keys) saved.delete(key);
  });
});

describe("atomic targeted workout mutations", () => {
  it.each(["lock", "edit", "duplicate"] as const)(
    "keeps the returned existing templates chronological after %s with imported date offsets",
    async (operation) => {
      const older = {
        ...template,
        id: "older",
        updatedAt: "2026-09-28T11:00:00+02:00",
      };
      const newer = {
        ...template,
        id: "newer",
        updatedAt: "2026-09-28T10:00:00.000Z",
      };
      saved.set(templatesKey, JSON.stringify([older, newer]));
      const result =
        operation === "duplicate"
          ? await duplicateWorkout(older.id, "de")
          : operation === "lock"
            ? await toggleWorkoutLock(older.id)
            : await upsertWorkout(older, { mustExist: true });
      expect("workouts" in result).toBe(true);
      if ("workouts" in result) {
        expect(
          result.workouts
            .filter((workout) => [older.id, newer.id].includes(workout.id))
            .map((workout) => workout.id),
        ).toEqual([newer.id, older.id]);
      }
      expect(read().find((workout) => workout.id === newer.id)).toEqual(newer);
    },
  );

  it("keeps a concurrently created copy when a previously loaded editor draft saves", async () => {
    const copy = duplicateWorkout(template.id, "de");
    const edit = upsertWorkout(
      { ...template, title: "Edited" },
      { mustExist: true },
    );
    const result = await copy;
    expect((await edit).status).toBe("saved");
    expect(read().find((item) => item.id === result.copy.id)).toEqual(
      result.copy,
    );
    expect(read().find((item) => item.id === template.id)?.title).toBe(
      "Edited",
    );
    expect(read().find((item) => item.id === legacy.id)).toEqual(legacy);
  });

  it("preserves raw legacy data on lock/unlock and delete of another template", async () => {
    await toggleWorkoutLock(template.id);
    expect(read().find((item) => item.id === legacy.id)).toEqual(legacy);
    await toggleWorkoutLock(template.id);
    expect((await deleteWorkout(template.id)).status).toBe("deleted");
    expect(read()).toEqual([legacy]);
  });

  it("rechecks a pending protection change before deleting or saving an old draft", async () => {
    const lock = toggleWorkoutLock(template.id);
    const remove = deleteWorkout(template.id);
    const edit = upsertWorkout(
      { ...template, title: "Old editor" },
      { mustExist: true },
    );
    await lock;
    expect((await remove).status).toBe("locked");
    expect((await edit).status).toBe("locked");
    expect(read()[0].title).toBe(template.title);
    expect(api.setItem).toHaveBeenCalledTimes(1);
  });

  it("protects active templates even when the saved session has only a recoverable identity", async () => {
    saved.set(sessionKey, JSON.stringify(active));
    expect((await deleteWorkout(template.id)).status).toBe("active");
    expect((await upsertWorkout(template, { mustExist: true })).status).toBe(
      "active",
    );
    expect(api.setItem).not.toHaveBeenCalled();
    expect((await toggleWorkoutLock(template.id)).status).toBe("updated");
  });

  it("captures an immutable editor draft but retains current completion metadata", async () => {
    const draft = structuredClone(template);
    draft.createdAt = "changed";
    delete draft.completedAt;
    const saving = upsertWorkout(draft, { mustExist: true });
    draft.exercises[0].repsPerSet[0] = 99;
    await saving;
    expect(read()[0]).toEqual(template);
  });

  it("never resurrects an existing editor target deleted while its screen was open", async () => {
    await deleteWorkout(template.id);
    expect((await upsertWorkout(template, { mustExist: true })).status).toBe(
      "missing",
    );
    expect(read()).toEqual([legacy]);
  });

  it("retains the editor's explicit save-as-completed action", async () => {
    const completedAt = "2026-09-23T19:00:00Z";
    await upsertWorkout({ ...template, completedAt }, { mustExist: true });
    expect(read()[0].completedAt).toBe(completedAt);
  });

  it.each(["{broken", "{}", "null"])(
    "does not replace malformed template storage %s",
    async (raw) => {
      saved.set(templatesKey, raw);
      for (const action of [
        () => toggleWorkoutLock(template.id),
        () => deleteWorkout(template.id),
        () => upsertWorkout(template, { mustExist: true }),
      ])
        await expect(action()).rejects.toThrow();
      expect(api.setItem).not.toHaveBeenCalled();
      expect(saved.get(templatesKey)).toBe(raw);
    },
  );

  it("rejects ambiguous IDs rather than mutating an arbitrary original", async () => {
    saved.set(
      templatesKey,
      JSON.stringify([template, { ...template, title: "Other" }]),
    );
    for (const action of [
      () => toggleWorkoutLock(template.id),
      () => deleteWorkout(template.id),
      () => upsertWorkout(template, { mustExist: true }),
    ])
      await expect(action()).rejects.toThrow("ambiguous-workout-id");
    expect(api.setItem).not.toHaveBeenCalled();
  });

  it("rejects all targeted writes from screens preceding a data replacement", async () => {
    const generation = getWorkoutDataGeneration();
    await runWorkoutDataTask(async () => undefined, { replaceData: true });
    for (const action of [
      () => toggleWorkoutLock(template.id, generation),
      () => deleteWorkout(template.id, generation),
      () =>
        upsertWorkout(template, {
          expectedGeneration: generation,
          mustExist: true,
        }),
      () => finalizeCompletedWorkout(template, entry, generation),
    ])
      await expect(action()).rejects.toBeInstanceOf(WorkoutDataChangedError);
    expect(api.getItem).not.toHaveBeenCalled();
    expect(api.multiGet).not.toHaveBeenCalled();
  });

  it("lets later queued writes run after an unsuccessful save without losing originals", async () => {
    api.setItem.mockRejectedValueOnce(new Error("disk-full"));
    await expect(
      upsertWorkout({ ...template, title: "Failed" }, { mustExist: true }),
    ).rejects.toThrow("disk-full");
    expect(read()[0]).toEqual(template);
    await toggleWorkoutLock(template.id);
    expect(read()[0].lockedAt).toBeDefined();
  });
});

describe("targeted workout completion", () => {
  it("rejects another history ID for an already recorded session", async () => {
    saved.set(sessionKey, JSON.stringify(active));
    saved.set(
      historyKey,
      JSON.stringify([{ ...entry, id: "first-completion" }]),
    );
    await expect(finalizeCompletedWorkout(template, entry)).rejects.toThrow(
      "workout-already-completed",
    );
    expect(api.multiSet).not.toHaveBeenCalled();
    expect(JSON.parse(saved.get(historyKey)!)).toHaveLength(1);
  });

  it("preserves intervening copies, current protection and raw history while finishing", async () => {
    saved.set(sessionKey, JSON.stringify(active));
    const rawHistory = { id: "old", unknown: "keep", exercises: null };
    saved.set(historyKey, JSON.stringify([rawHistory]));
    const { copy } = await duplicateWorkout(template.id, "de");
    await toggleWorkoutLock(template.id);
    await finalizeCompletedWorkout(
      { ...template, completedAt: entry.completedAt },
      entry,
    );
    expect(read().find((item) => item.id === copy.id)).toEqual(copy);
    expect(read().find((item) => item.id === legacy.id)).toEqual(legacy);
    expect(
      read().find((item) => item.id === template.id)?.lockedAt,
    ).toBeDefined();
    expect(JSON.parse(saved.get(historyKey)!)).toEqual([entry, rawHistory]);
    expect(saved.has(sessionKey)).toBe(false);
  });

  it("does not finalize or clear a newer session with the same workout ID", async () => {
    const replacement = { ...active, startedAt: "2026-09-23T18:00:00Z" };
    saved.set(sessionKey, JSON.stringify(replacement));
    await expect(finalizeCompletedWorkout(template, entry)).rejects.toThrow(
      "active-workout-changed",
    );
    expect(api.multiSet).not.toHaveBeenCalled();
    expect(JSON.parse(saved.get(sessionKey)!)).toEqual(replacement);
  });

  it("rolls back partial completion writes to the exact current raw data", async () => {
    saved.set(sessionKey, JSON.stringify(active));
    const before = new Map(saved);
    api.multiSet.mockImplementationOnce(async (entries: [string, string][]) => {
      saved.set(entries[0][0], entries[0][1]);
      throw new Error("disk-full");
    });
    await expect(finalizeCompletedWorkout(template, entry)).rejects.toThrow(
      "disk-full",
    );
    expect(saved).toEqual(before);
  });

  it("rejects unreadable history without overwriting it or clearing the session", async () => {
    saved.set(sessionKey, JSON.stringify(active));
    saved.set(historyKey, "{broken");
    await expect(finalizeCompletedWorkout(template, entry)).rejects.toThrow();
    expect(api.multiSet).not.toHaveBeenCalled();
    expect(saved.has(sessionKey)).toBe(true);
  });
});
