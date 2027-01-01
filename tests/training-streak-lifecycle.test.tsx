import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TrainingStreak } from "../components/training-streak";
import type {
  TrainingStreak as Streak,
  TrainingStreakPlan,
} from "../lib/training-streaks";
import type { WorkoutHistoryEntry } from "../lib/workouts";

const runtime = vi.hoisted(() => ({
  journalGeneration: 0,
  workoutGeneration: 0,
  useState: vi.fn(),
  useRef: vi.fn(),
  focus: vi.fn(),
  appState: vi.fn(),
  removeListener: vi.fn(),
  loadHistory: vi.fn(),
  loadPlan: vi.fn(),
  push: vi.fn(),
  updateWidget: vi.fn(),
}));
vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  useState: runtime.useState,
  useRef: runtime.useRef,
  useCallback: (callback: unknown) => callback,
}));
vi.mock("react-native", () => ({
  AppState: { addEventListener: runtime.appState },
}));
vi.mock("expo-router", () => ({
  useFocusEffect: runtime.focus,
  useRouter: () => ({ push: runtime.push }),
}));
vi.mock("@/components/training-streak-card", () => ({
  TrainingStreakCard: "TrainingStreakCard",
}));
vi.mock("@/lib/journal-tasks", () => ({
  getJournalGeneration: () => runtime.journalGeneration,
}));
vi.mock("@/lib/workouts", () => ({
  getWorkoutDataGeneration: () => runtime.workoutGeneration,
  runWorkoutDataTask: (task: () => Promise<unknown>) => task(),
  loadWorkoutHistory: runtime.loadHistory,
}));
vi.mock("@/lib/streak-widget", () => ({
  updateStreakWidget: runtime.updateWidget,
}));
vi.mock("@/lib/training-streak-plan", () => ({
  loadTrainingStreakPlan: runtime.loadPlan,
}));
vi.mock(
  "@/lib/training-streaks",
  async () => import("../lib/training-streaks"),
);

const schedule: TrainingStreakPlan = {
  version: 1,
  revisions: [{ effectiveFrom: "2026-09-21", days: ["monday", "wednesday"] }],
};
const history: WorkoutHistoryEntry[] = [
  {
    id: "completed-monday",
    workoutId: "workout",
    workoutTitle: "Training",
    startedAt: "2026-09-21T10:00:00",
    completedAt: "2026-09-21T10:00:05",
    exercises: [
      {
        exerciseId: "exercise",
        name: "Press",
        sets: [{ setNumber: 1, reps: 1 }],
      },
    ],
  },
];
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
async function settle() {
  for (let index = 0; index < 12; index += 1) await Promise.resolve();
}

const hosts: StreakHost[] = [];
class StreakHost {
  private value: Streak | null = null;
  private refs: { current: unknown }[] = [];
  private refCursor = 0;
  private focusEffect?: () => (() => void) | void;
  private cleanup?: () => void;
  writes = 0;

  constructor() {
    hosts.push(this);
    runtime.useState.mockImplementation(() => [
      this.value,
      (value: Streak | null) => {
        this.writes += 1;
        this.value = value;
      },
    ]);
    runtime.useRef.mockImplementation((initial: unknown) => {
      const index = this.refCursor++;
      return (this.refs[index] ??= { current: initial });
    });
    runtime.focus.mockImplementation((effect: () => (() => void) | void) => {
      this.focusEffect = effect;
    });
    this.render();
  }
  render() {
    this.refCursor = 0;
    return TrainingStreak({});
  }
  streak() {
    return this.render()?.props.streak as Streak | undefined;
  }
  focus() {
    this.cleanup = this.focusEffect?.() || undefined;
  }
  blur() {
    this.cleanup?.();
    this.cleanup = undefined;
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-09-23T12:00:00"));
  vi.clearAllMocks();
  vi.stubGlobal("React", React);
  runtime.journalGeneration = 0;
  runtime.workoutGeneration = 0;
  runtime.loadHistory.mockReset().mockResolvedValue(history);
  runtime.loadPlan.mockReset().mockResolvedValue(schedule);
  runtime.appState.mockReturnValue({ remove: runtime.removeListener });
  runtime.updateWidget.mockResolvedValue("updated");
});
afterEach(() => {
  for (const host of hosts.splice(0)) host.blur();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("connected training streak lifecycle", () => {
  it.each(["workout", "journal", "date"])(
    "clears the old streak on refocus after %s changed while away",
    async (domain) => {
      const host = new StreakHost();
      host.focus();
      await settle();
      expect(host.streak()?.current).toBe(1);
      host.blur();
      if (domain === "workout") runtime.workoutGeneration += 1;
      if (domain === "journal") runtime.journalGeneration += 1;
      if (domain === "date") vi.setSystemTime(new Date("2026-09-24T08:00:00"));
      const pending = deferred<WorkoutHistoryEntry[]>();
      runtime.loadHistory.mockReturnValueOnce(pending.promise);
      host.focus();
      expect(host.streak()).toBeUndefined();
      pending.resolve([]);
      await settle();
      expect(host.streak()?.current).toBe(0);
    },
  );
  it("mirrors each displayed streak into the home-screen widget", async () => {
    const host = new StreakHost();
    host.focus();
    await settle();
    expect(runtime.updateWidget).toHaveBeenCalledTimes(1);
    expect(runtime.updateWidget).toHaveBeenLastCalledWith(host.streak());
    runtime.workoutGeneration += 1;
    runtime.loadHistory.mockResolvedValue([]);
    await vi.advanceTimersByTimeAsync(1000);
    expect(runtime.updateWidget).toHaveBeenCalledTimes(2);
    expect(runtime.updateWidget).toHaveBeenLastCalledWith(
      expect.objectContaining({ current: 0, today: "pending" }),
    );
  });

  it("does not mirror a read that was invalidated before it finished", async () => {
    const host = new StreakHost();
    const pending = deferred<WorkoutHistoryEntry[]>();
    runtime.loadHistory.mockReturnValueOnce(pending.promise);
    host.focus();
    runtime.workoutGeneration += 1;
    pending.resolve(history);
    await settle();
    expect(runtime.updateWidget).not.toHaveBeenCalled();
  });

  it("does not read storage again on unchanged one-second ticks", async () => {
    const host = new StreakHost();
    host.focus();
    await settle();
    expect(host.streak()).toMatchObject({ current: 1, today: "pending" });
    expect(host.render()?.props.compact).toBe(true);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(runtime.loadHistory).toHaveBeenCalledTimes(1);
    expect(runtime.loadPlan).toHaveBeenCalledTimes(1);
  });

  it("reloads after both reset start and finish, rejecting a read from the intermediate generation", async () => {
    const host = new StreakHost();
    host.focus();
    await settle();
    const intermediate = deferred<TrainingStreakPlan>();
    runtime.loadPlan.mockReturnValueOnce(intermediate.promise);
    runtime.journalGeneration = 1;
    await vi.advanceTimersByTimeAsync(1000);
    expect(host.streak()).toBeUndefined();
    expect(runtime.loadPlan).toHaveBeenCalledTimes(2);

    runtime.journalGeneration = 2;
    runtime.loadPlan.mockResolvedValue({ version: 1, revisions: [] });
    runtime.loadHistory.mockResolvedValue([]);
    intermediate.resolve(schedule);
    await settle();
    expect(host.streak()).toBeUndefined();

    await vi.advanceTimersByTimeAsync(1000);
    expect(host.streak()).toMatchObject({
      current: 0,
      best: 0,
      startedOn: null,
    });
    expect(runtime.loadPlan).toHaveBeenCalledTimes(3);
    await vi.advanceTimersByTimeAsync(5000);
    expect(runtime.loadPlan).toHaveBeenCalledTimes(3);
  });

  it("recovers from a workout replacement with only a start-generation change during an initial read", async () => {
    const oldHistory = deferred<WorkoutHistoryEntry[]>();
    runtime.loadHistory.mockReturnValueOnce(oldHistory.promise);
    const host = new StreakHost();
    host.focus();
    runtime.workoutGeneration = 1;
    runtime.loadHistory.mockResolvedValue([]);
    oldHistory.resolve(history);
    await settle();
    expect(host.streak()).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1000);
    expect(host.streak()).toMatchObject({
      current: 0,
      best: 0,
      today: "pending",
    });
    expect(runtime.loadHistory).toHaveBeenCalledTimes(2);
  });

  it("ignores a late result after blur and removes its timer and app-state listener", async () => {
    const pending = deferred<WorkoutHistoryEntry[]>();
    runtime.loadHistory.mockReturnValueOnce(pending.promise);
    const host = new StreakHost();
    host.focus();
    host.blur();
    pending.resolve(history);
    await settle();
    runtime.journalGeneration += 1;
    await vi.advanceTimersByTimeAsync(3000);
    expect(host.writes).toBe(0);
    expect(runtime.loadHistory).toHaveBeenCalledTimes(1);
    expect(runtime.removeListener).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("refreshes at local midnight and on foreground without requiring a tab change", async () => {
    vi.setSystemTime(new Date("2026-09-23T23:59:59"));
    const host = new StreakHost();
    host.focus();
    await settle();
    expect(host.streak()?.current).toBe(1);
    await vi.advanceTimersByTimeAsync(1000);
    expect(host.streak()).toMatchObject({
      current: 0,
      best: 1,
      lastMissedDate: "2026-09-23",
    });
    const listener = runtime.appState.mock.calls[0][1] as (
      state: string,
    ) => void;
    listener("background");
    expect(runtime.loadHistory).toHaveBeenCalledTimes(2);
    listener("active");
    await settle();
    expect(runtime.loadHistory).toHaveBeenCalledTimes(3);
  });
});
