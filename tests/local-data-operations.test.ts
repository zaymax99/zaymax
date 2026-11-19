import { beforeEach, describe, expect, it, vi } from "vitest";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { runLocalDataTask } from "../lib/local-data-operations";
import { updateSettings } from "../lib/settings-updates";
import { stopAppSounds } from "../lib/app-sounds";
import { cancelRestTimerNotification } from "../lib/rest-timer-notifications";
import {
  runJournalTask,
  JournalTaskSupersededError,
} from "../lib/journal-tasks";
import { saveReminders, type Reminder } from "../lib/reminders";
import { saveProfile, PROFILE_STORAGE_KEY } from "../lib/profile";
import { getProfileGeneration } from "../lib/profile-tasks";
import {
  getWorkoutDataGeneration,
  saveActiveSession,
  saveWorkouts,
  WorkoutDataChangedError,
  type ActiveSession,
  type Workout,
} from "../lib/workouts";

const storage = vi.hoisted(() => ({
  getItem: vi.fn(),
  setItem: vi.fn(),
  removeItem: vi.fn(),
  multiGet: vi.fn(),
  multiSet: vi.fn(),
  multiRemove: vi.fn(),
  getAllKeys: vi.fn(),
}));
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: storage,
}));

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
async function flush() {
  for (let index = 0; index < 40; index += 1) await Promise.resolve();
}

const workout: Workout = {
  id: "push",
  title: "Push",
  createdAt: "2026-09-23T18:00:00Z",
  updatedAt: "2026-09-23T18:00:00Z",
  exercises: [
    {
      id: "bench",
      name: "Bench",
      sets: 1,
      reps: 10,
      repsPerSet: [10],
      weightsPerSetKg: [30],
    },
  ],
};
const reminders: Reminder[] = [
  {
    id: "note",
    text: "Today's note",
    createdAt: "2026-09-23T18:00:00Z",
    updatedAt: "2026-09-23T18:00:00Z",
  },
];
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
const keys = [
  "zaymax.settings.v1",
  "zaymax.reminders.v1",
  "zaymax.workouts.builder.v1",
  PROFILE_STORAGE_KEY,
];
let saved: Map<string, string>;
let writeGates: Map<string, ReturnType<typeof deferred>>;

function writeAllDomains() {
  return [
    updateSettings({ restSeconds: 120 }),
    runJournalTask(() => saveReminders(reminders)),
    saveWorkouts([workout]),
    saveProfile({ onboardingCompleted: true, weightKg: 80, heightCm: 180 }),
  ];
}
async function rawSnapshot() {
  const currentKeys = await AsyncStorage.getAllKeys();
  return Object.fromEntries(await AsyncStorage.multiGet([...currentKeys]));
}

beforeEach(async () => {
  // All domain queues are real; this barrier also catches a leaked prior lock.
  await runLocalDataTask(async () => undefined);
  vi.resetAllMocks();
  saved = new Map();
  writeGates = new Map();
  storage.getItem.mockImplementation(
    async (key: string) => saved.get(key) ?? null,
  );
  storage.setItem.mockImplementation(async (key: string, value: string) => {
    await writeGates.get(key)?.promise;
    saved.set(key, value);
  });
  storage.removeItem.mockImplementation(async (key: string) => {
    saved.delete(key);
  });
  storage.getAllKeys.mockImplementation(async () => [...saved.keys()]);
  storage.multiGet.mockImplementation(async (requested: string[]) =>
    requested.map((key) => [key, saved.get(key) ?? null]),
  );
  storage.multiSet.mockImplementation(async (entries: [string, string][]) => {
    for (const [key, value] of entries) saved.set(key, value);
  });
  storage.multiRemove.mockImplementation(async (requested: string[]) => {
    for (const key of requested) saved.delete(key);
  });
});

describe("cross-domain local-data coordination with the real queues", () => {
  it("stops pending feedback on replacement but not on a read-only backup", async () => {
    await runLocalDataTask(async () => undefined);
    expect(stopAppSounds).not.toHaveBeenCalled();
    expect(cancelRestTimerNotification).not.toHaveBeenCalled();
    await runLocalDataTask(async () => undefined, { replaceData: true });
    expect(stopAppSounds).toHaveBeenCalledOnce();
    expect(cancelRestTimerNotification).toHaveBeenCalledOnce();
  });
  it("waits for pending settings, journal, workout and profile writes before taking a snapshot", async () => {
    for (const key of keys) writeGates.set(key, deferred());
    const writes = writeAllDomains();
    const read = vi.fn(rawSnapshot);
    const snapshot = runLocalDataTask(read);
    try {
      await flush();
      for (const key of keys.slice(0, -1)) {
        expect(read).not.toHaveBeenCalled();
        writeGates.get(key)!.resolve();
        await flush();
      }
      expect(read).not.toHaveBeenCalled();
    } finally {
      for (const gate of writeGates.values()) gate.resolve();
    }
    await Promise.all(writes);
    const result = await snapshot;
    expect(Object.keys(result).sort()).toEqual([...keys].sort());
    expect(JSON.parse(result["zaymax.settings.v1"]!).restSeconds).toBe(120);
    expect(JSON.parse(result["zaymax.reminders.v1"]!)).toEqual(reminders);
    expect(JSON.parse(result["zaymax.workouts.builder.v1"]!)).toEqual([
      workout,
    ]);
    expect(JSON.parse(result[PROFILE_STORAGE_KEY]!).weightKg).toBe(80);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("keeps a snapshot exclusive in all four domains until its callback finishes", async () => {
    const gate = deferred();
    const entered = deferred();
    const snapshot = runLocalDataTask(async () => {
      entered.resolve();
      await gate.promise;
      return "consistent-snapshot";
    });
    await entered.promise;
    const writes = writeAllDomains();
    try {
      await flush();
      expect(storage.setItem).not.toHaveBeenCalled();
    } finally {
      gate.resolve();
    }
    expect(await snapshot).toBe("consistent-snapshot");
    await Promise.all(writes);
    expect([...saved.keys()].sort()).toEqual([...keys].sort());
  });

  it.each(["restore", "delete"])(
    "does not let an old settings choice overwrite a queued %s",
    async (operation) => {
      const gate = deferred();
      const replacement = runLocalDataTask(
        async () => {
          await gate.promise;
          saved.clear();
          if (operation === "restore") {
            saved.set(
              "zaymax.settings.v1",
              JSON.stringify({ restSeconds: 180, weightUnit: "kg" }),
            );
          }
        },
        { replaceData: true },
      );
      const oldChoice = updateSettings({ weightUnit: "lbs" });
      const rejected = expect(oldChoice).rejects.toThrow(
        "settings-data-replaced",
      );
      await flush();
      gate.resolve();
      await replacement;
      await rejected;
      expect(storage.setItem).not.toHaveBeenCalled();
      if (operation === "restore") {
        expect(JSON.parse(saved.get("zaymax.settings.v1")!)).toEqual({
          restSeconds: 180,
          weightUnit: "kg",
        });
      } else {
        expect(saved.size).toBe(0);
      }
    },
  );

  it("keeps restored storage authoritative over old timer, note and Health/profile callbacks", async () => {
    const workoutGeneration = getWorkoutDataGeneration();
    const profileGeneration = getProfileGeneration();
    const entered = deferred();
    const release = deferred();
    const replacement = runLocalDataTask(
      async () => {
        entered.resolve();
        await release.promise;
        await AsyncStorage.multiSet([
          ["zaymax.active-session.v1", "restored-session"],
        ]);
        return "restored";
      },
      { replaceData: true },
    );
    await entered.promise;
    const staleWorkout = saveActiveSession(session, workoutGeneration);
    const staleJournal = runJournalTask(() => saveReminders(reminders));
    const staleProfile = saveProfile(
      { onboardingCompleted: true, weightKg: 90 },
      profileGeneration,
    );
    // Attach the rejection consumer before allowing the queues to continue.
    const results = Promise.allSettled([
      staleWorkout,
      staleJournal,
      staleProfile,
    ]);
    release.resolve();
    expect(await replacement).toBe("restored");
    const outcomes = await results;
    expect(outcomes[0]).toMatchObject({
      status: "rejected",
      reason: expect.any(WorkoutDataChangedError),
    });
    expect(outcomes[1]).toMatchObject({
      status: "rejected",
      reason: expect.any(JournalTaskSupersededError),
    });
    // Profile/Health intentionally cancels obsolete callbacks with undefined.
    expect(outcomes[2]).toEqual({ status: "fulfilled", value: undefined });
    expect(Object.fromEntries(saved)).toEqual({
      "zaymax.active-session.v1": "restored-session",
    });
  });

  it.each([false, true])(
    "releases every lock after callback failure (replacement: %s)",
    async (replaceData) => {
      const failure = new Error("snapshot-or-restore-failed");
      await expect(
        runLocalDataTask(
          async () => {
            throw failure;
          },
          { replaceData },
        ),
      ).rejects.toBe(failure);
      await Promise.all(writeAllDomains());
      const result = await runLocalDataTask(rawSnapshot);
      expect(Object.keys(result).sort()).toEqual([...keys].sort());
    },
  );
});
vi.mock("../lib/rest-timer-notifications", () => ({
  cancelRestTimerNotification: vi.fn(async () => undefined),
}));
vi.mock("../lib/app-sounds", () => ({ stopAppSounds: vi.fn() }));
