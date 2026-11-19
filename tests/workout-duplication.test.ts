import { beforeEach, describe, expect, it, vi } from "vitest";
import { createWorkoutDuplicate } from "../lib/workout-duplication";
import {
  duplicateWorkout,
  getWorkoutDataGeneration,
  runWorkoutDataTask,
  saveWorkouts,
  WorkoutDataChangedError,
  type Workout,
} from "../lib/workouts";

const storage = vi.hoisted(() => ({ getItem: vi.fn(), setItem: vi.fn() }));
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: storage,
}));
const key = "zaymax.workouts.builder.v1";
const source: Workout = {
  id: "push",
  title: "Push",
  createdAt: "2026-09-01T12:00:00Z",
  updatedAt: "2026-09-20T12:00:00Z",
  completedAt: "2026-09-22T12:00:00Z",
  lockedAt: "2026-09-22T12:00:00Z",
  exercises: [
    {
      id: "bench",
      name: "Brustpresse",
      sets: 2,
      reps: 10,
      repsPerSet: [10, 8],
      weightKg: 20.25,
      weightsPerSetKg: [20.25, null],
      note: "Langsam absenken",
    },
  ],
};
let saved: Map<string, string>;
function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
beforeEach(async () => {
  await runWorkoutDataTask(async () => undefined, { replaceData: true });
  vi.resetAllMocks();
  saved = new Map([
    [key, JSON.stringify([source])],
    ["zaymax.active-session.v1", "active-original"],
    ["zaymax.workout-history.v1", "history-original"],
  ]);
  storage.getItem.mockImplementation(
    async (key: string) => saved.get(key) ?? null,
  );
  storage.setItem.mockImplementation(async (key: string, value: string) => {
    saved.set(key, value);
  });
});

describe("independent workout template copies", () => {
  it.each([
    ["de", "Kopie"],
    ["en", "Copy"],
    ["pl", "Kopia"],
  ] as const)("uses a unique localized title in %s", (language, label) => {
    const existing = [
      source,
      { ...source, id: "copy1", title: `Push (${label})` },
      { ...source, id: "copy2", title: `push (${label.toLowerCase()} 2)` },
    ];
    const result = createWorkoutDuplicate(
      source,
      existing,
      language,
      () => "new-id",
    );
    expect(result.title).toBe(`Push (${label} 3)`);
  });
  it("deep-copies all template values with new distinct IDs and fresh unlocked/uncompleted metadata", () => {
    const now = new Date("2026-09-23T12:00:00Z");
    const original = structuredClone(source);
    const copy = createWorkoutDuplicate(
      original,
      [original],
      "de",
      () => "push",
      now,
    );
    expect(copy.id).not.toBe(original.id);
    expect(copy.exercises[0].id).not.toBe(original.exercises[0].id);
    expect(new Set([copy.id, copy.exercises[0].id]).size).toBe(2);
    expect(copy).not.toHaveProperty("lockedAt");
    expect(copy).not.toHaveProperty("completedAt");
    expect(copy.createdAt).toBe(now.toISOString());
    expect(copy.updatedAt).toBe(now.toISOString());
    expect(copy.exercises[0]).toMatchObject({
      name: "Brustpresse",
      note: "Langsam absenken",
      repsPerSet: [10, 8],
      weightsPerSetKg: [20.25, null],
    });
    copy.exercises[0].repsPerSet[0] = 99;
    copy.exercises[0].weightsPerSetKg[0] = 99;
    copy.exercises[0].note = "Changed";
    expect(original).toEqual(source);
  });
  it("only writes templates and never reads or copies active session progress/history", async () => {
    const result = await duplicateWorkout(source.id, "de");
    expect(result.workouts).toHaveLength(2);
    expect(result.copy.exercises[0].repsPerSet).toEqual([10, 8]);
    expect(storage.getItem.mock.calls).toEqual([[key]]);
    expect(storage.setItem).toHaveBeenCalledTimes(1);
    expect(storage.setItem.mock.calls[0][0]).toBe(key);
    expect(saved.get("zaymax.active-session.v1")).toBe("active-original");
    expect(saved.get("zaymax.workout-history.v1")).toBe("history-original");
  });
  it("preserves every original raw record, legacy value and unknown field while normalizing only the new copy", async () => {
    const legacy = {
      ...source,
      futureMetadata: { arbitrary: [1, "keep", null] },
      exercises: [
        {
          ...source.exercises[0],
          reps: 1000,
          repsPerSet: [1000, 1200],
          weightKg: 99999,
          weightsPerSetKg: [99999, 0.125],
          futureExerciseData: { mode: "legacy" },
        },
        { id: "unreadable-but-retained-exercise", unknownShape: true },
      ],
    };
    const originals = [
      {
        id: "other",
        title: "Other",
        exercises: [
          {
            id: "other-exercise",
            name: "Press",
            sets: 40,
            reps: 1500,
            weightKg: 88888,
          },
        ],
        unknown: "retained",
        createdAt: "legacy-date",
      },
      legacy,
      {
        id: "unsupported",
        title: "Future plan",
        futureSchema: { data: [1, 2] },
      },
      null,
    ];
    saved.set(key, JSON.stringify(originals));
    const result = await duplicateWorkout("push", "de");
    const persisted = JSON.parse(saved.get(key)!);
    expect(persisted.slice(1)).toEqual(originals);
    expect(JSON.stringify(persisted.slice(1))).toBe(JSON.stringify(originals));
    expect(result.copy.exercises).toHaveLength(1);
    expect(result.copy.exercises[0]).toMatchObject({
      repsPerSet: [999, 999],
      weightsPerSetKg: [5000, 0.125],
    });
    expect(result.copy).not.toHaveProperty("futureMetadata");
    expect(
      result.workouts.find((workout) => workout.id === "push")?.exercises[0]
        .repsPerSet,
    ).toEqual([999, 999]);
  });
  it.each(["{broken", "{}", "null", '"not-an-array"'])(
    "never overwrites malformed storage %s",
    async (raw) => {
      saved.set(key, raw);
      await expect(duplicateWorkout("push", "de")).rejects.toThrow();
      expect(storage.setItem).not.toHaveBeenCalled();
      expect(saved.get(key)).toBe(raw);
    },
  );
  it("rejects an unreadable or ambiguous selected source without writing a replacement", async () => {
    for (const originals of [
      [{ ...source, exercises: [] }],
      [source, { ...source, title: "Same ID, different template" }],
    ]) {
      const raw = JSON.stringify(originals);
      saved.set(key, raw);
      await expect(duplicateWorkout("push", "de")).rejects.toThrow();
      expect(storage.setItem).not.toHaveBeenCalled();
      expect(saved.get(key)).toBe(raw);
    }
  });
  it("reserves IDs and titles belonging to records that cannot be rendered yet", async () => {
    const now = vi.spyOn(Date, "now").mockReturnValue(123);
    const random = vi.spyOn(Math, "random").mockReturnValue(0.5);
    try {
      const future = {
        id: "123-i",
        title: "Push (Kopie)",
        exercises: [{ id: "123-i-1", missingName: true }],
      };
      saved.set(key, JSON.stringify([source, future]));
      const { copy } = await duplicateWorkout("push", "de");
      expect(copy.id).toBe("123-i-2");
      expect(copy.exercises[0].id).toBe("123-i-3");
      expect(copy.title).toBe("Push (Kopie 2)");
      expect(JSON.parse(saved.get(key)!).slice(1)).toEqual([source, future]);
    } finally {
      now.mockRestore();
      random.mockRestore();
    }
  });
  it("serializes simultaneous duplicates without losing either copy or reusing titles/IDs", async () => {
    const [first, second] = await Promise.all([
      duplicateWorkout("push", "de"),
      duplicateWorkout("push", "de"),
    ]);
    const stored = JSON.parse(saved.get(key)!) as Workout[];
    expect(stored).toHaveLength(3);
    expect(first.copy.title).toBe("Push (Kopie)");
    expect(second.copy.title).toBe("Push (Kopie 2)");
    expect(
      new Set(
        stored.flatMap((workout) => [
          workout.id,
          ...workout.exercises.map((exercise) => exercise.id),
        ]),
      ).size,
    ).toBe(6);
  });
  it("loads the latest stored template after an already queued update without losing other templates", async () => {
    const latest = {
      ...source,
      title: "Updated",
      exercises: [{ ...source.exercises[0], repsPerSet: [12, 9] }],
    };
    const other = { ...source, id: "pull", title: "Pull" };
    const writing = saveWorkouts([latest, other]);
    const copying = duplicateWorkout("push", "en");
    await writing;
    const result = await copying;
    expect(result.copy.title).toBe("Updated (Copy)");
    expect(result.copy.exercises[0].repsPerSet).toEqual([12, 9]);
    expect(result.workouts.some((workout) => workout.id === "pull")).toBe(true);
  });
  it("rejects an old copy queued behind reset before reading or writing storage", async () => {
    const generation = getWorkoutDataGeneration();
    const wait = deferred();
    const blocker = runWorkoutDataTask(() => wait.promise);
    const reset = runWorkoutDataTask(
      async () => {
        saved.delete(key);
      },
      { replaceData: true },
    );
    const copying = duplicateWorkout("push", "de", generation);
    const rejected = expect(copying).rejects.toBeInstanceOf(
      WorkoutDataChangedError,
    );
    wait.resolve();
    await blocker;
    await reset;
    await rejected;
    expect(saved.has(key)).toBe(false);
    expect(storage.getItem).not.toHaveBeenCalled();
    expect(storage.setItem).not.toHaveBeenCalled();
  });
  it("does not report success or alter source data when a write fails; a retry still works", async () => {
    storage.setItem.mockRejectedValueOnce(new Error("storage-full"));
    await expect(duplicateWorkout("push", "de")).rejects.toThrow(
      "storage-full",
    );
    expect(JSON.parse(saved.get(key)!)).toEqual([source]);
    expect((await duplicateWorkout("push", "de")).workouts).toHaveLength(2);
  });
  it("does not recreate a deleted template from a stale Home card", async () => {
    saved.set(key, "[]");
    await expect(duplicateWorkout("push", "de")).rejects.toThrow(
      "workout-not-found",
    );
    expect(storage.setItem).not.toHaveBeenCalled();
  });
});
