import { beforeEach, describe, expect, it, vi } from "vitest";

import { isValidBackupValue } from "../lib/backup-validation";
import { runJournalTask } from "../lib/journal-tasks";
import { saveTrainingDays } from "../lib/reminders";
import {
  loadTrainingStreakPlan,
  TRAINING_DAYS_STORAGE_KEY,
} from "../lib/training-streak-plan";
import { TRAINING_STREAK_PLAN_KEY } from "../lib/training-streaks";

const storage = vi.hoisted(() => ({
  getItem: vi.fn(),
  setItem: vi.fn(),
  multiSet: vi.fn(),
  multiRemove: vi.fn(),
}));
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: storage,
}));
let values: Map<string, string>;
const now = new Date(2026, 8, 23, 12);
beforeEach(() => {
  vi.resetAllMocks();
  values = new Map();
  storage.getItem.mockImplementation(
    async (key: string) => values.get(key) ?? null,
  );
  storage.setItem.mockImplementation(async (key: string, value: string) => {
    values.set(key, value);
  });
  storage.multiSet.mockImplementation(async (entries: [string, string][]) => {
    for (const [key, value] of entries) values.set(key, value);
  });
  storage.multiRemove.mockImplementation(async (keys: string[]) => {
    for (const key of keys) values.delete(key);
  });
});

describe("training streak plan persistence and backup", () => {
  it("migrates existing weekdays only once starting today", async () => {
    values.set(
      TRAINING_DAYS_STORAGE_KEY,
      JSON.stringify(["monday", "wednesday"]),
    );
    const first = await loadTrainingStreakPlan(now);
    expect(first.revisions[0].effectiveFrom).toBe("2026-09-23");
    expect(await loadTrainingStreakPlan(new Date(2026, 8, 25, 12))).toEqual(
      first,
    );
    expect(storage.setItem).toHaveBeenCalledTimes(1);
  });
  it("does not start an empty schedule when home is opened", async () => {
    expect((await loadTrainingStreakPlan(now)).revisions).toEqual([]);
    expect(storage.setItem).not.toHaveBeenCalled();
    await runJournalTask(() => saveTrainingDays(["wednesday"], now));
    const saved = JSON.parse(values.get(TRAINING_STREAK_PLAN_KEY)!);
    expect(saved.revisions).toEqual([
      { effectiveFrom: "2026-09-23", days: ["wednesday"] },
    ]);
  });
  it("preserves today's old schedule when the first migration happens during a change", async () => {
    values.set(TRAINING_DAYS_STORAGE_KEY, JSON.stringify(["wednesday"]));
    await runJournalTask(() => saveTrainingDays([], now));
    expect(JSON.parse(values.get(TRAINING_STREAK_PLAN_KEY)!).revisions).toEqual(
      [
        { effectiveFrom: "2026-09-23", days: ["wednesday"] },
        { effectiveFrom: "2026-09-24", days: [] },
      ],
    );
    expect(JSON.parse(values.get(TRAINING_DAYS_STORAGE_KEY)!)).toEqual([]);
  });
  it("rolls back both values after a partial two-key write failure", async () => {
    values.set(TRAINING_DAYS_STORAGE_KEY, JSON.stringify(["wednesday"]));
    const before = new Map(values);
    storage.multiSet.mockImplementationOnce(
      async (entries: [string, string][]) => {
        values.set(...entries[0]);
        values.set(...entries[1]);
        throw new Error("Partial native write");
      },
    );
    await expect(
      runJournalTask(() => saveTrainingDays(["friday"], now)),
    ).rejects.toThrow("Partial native write");
    expect(values).toEqual(before);
    await runJournalTask(() => saveTrainingDays(["friday"], now));
    expect(JSON.parse(values.get(TRAINING_DAYS_STORAGE_KEY)!)).toEqual([
      "friday",
    ]);
  });
  it("keeps a malformed stored plan instead of overwriting historical obligations", async () => {
    values.set(TRAINING_STREAK_PLAN_KEY, "{broken");
    await expect(loadTrainingStreakPlan(now)).rejects.toThrow();
    await expect(
      runJournalTask(() => saveTrainingDays(["friday"], now)),
    ).rejects.toThrow();
    expect(values.get(TRAINING_STREAK_PLAN_KEY)).toBe("{broken");
    expect(storage.multiSet).not.toHaveBeenCalled();
  });
  it("accepts portable versioned plans in backup validation and rejects malformed ones", async () => {
    await runJournalTask(() => saveTrainingDays(["wednesday"], now));
    expect(
      isValidBackupValue(
        TRAINING_STREAK_PLAN_KEY,
        values.get(TRAINING_STREAK_PLAN_KEY)!,
      ),
    ).toBe(true);
    expect(
      isValidBackupValue(
        TRAINING_STREAK_PLAN_KEY,
        '{"version":1,"revisions":[{"effectiveFrom":"2026-02-30","days":["monday"]}]}',
      ),
    ).toBe(false);
    expect(
      isValidBackupValue(
        TRAINING_STREAK_PLAN_KEY,
        '{"version":2,"revisions":[]}',
      ),
    ).toBe(false);
  });
  it("uses restored plans unchanged, while legacy backups without a plan migrate from import day", async () => {
    const restored = {
      version: 1,
      revisions: [{ effectiveFrom: "2026-09-21", days: ["monday"] }],
    };
    values.set(TRAINING_STREAK_PLAN_KEY, JSON.stringify(restored));
    values.set(TRAINING_DAYS_STORAGE_KEY, JSON.stringify(["monday"]));
    expect(await loadTrainingStreakPlan(now)).toEqual(restored);
    await runJournalTask(
      async () => {
        values.delete(TRAINING_STREAK_PLAN_KEY);
      },
      { replaceData: true },
    );
    expect((await loadTrainingStreakPlan(now)).revisions[0].effectiveFrom).toBe(
      "2026-09-23",
    );
  });
  it("does not resurrect a plan read queued behind a local reset", async () => {
    values.set(TRAINING_DAYS_STORAGE_KEY, JSON.stringify(["monday"]));
    let release!: () => void;
    const hold = new Promise<void>((resolve) => {
      release = resolve;
    });
    const running = runJournalTask(async () => {
      await hold;
    });
    const reset = runJournalTask(
      async () => {
        values.clear();
      },
      { replaceData: true },
    );
    const stale = expect(loadTrainingStreakPlan(now)).rejects.toThrow(
      "Journal data was replaced",
    );
    release();
    await Promise.all([running, reset, stale]);
    expect(values.size).toBe(0);
    expect((await loadTrainingStreakPlan(now)).revisions).toEqual([]);
  });
});
