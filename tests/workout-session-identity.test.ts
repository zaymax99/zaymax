import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ActiveSessionChangedError,
  clearActiveSession,
  initializeActiveSession,
  loadActiveSession,
  saveActiveSession,
  type ActiveSession,
} from "../lib/workouts";

const api = vi.hoisted(() => ({
  getItem: vi.fn(),
  setItem: vi.fn(),
  removeItem: vi.fn(),
}));
vi.mock("@react-native-async-storage/async-storage", () => ({ default: api }));

const key = "zaymax.active-session.v1";
const session: ActiveSession = {
  workoutId: "push",
  startedAt: "2026-09-28T18:00:00.000Z",
  activeElapsedSeconds: 0,
  skippedExercises: {},
  completedSets: { press: [false] },
  setValues: { press: [{ reps: 10, weightKg: 20 }] },
  baselineSetValues: { press: [{ reps: 10, weightKg: 20 }] },
  restSeconds: 90,
  restRemaining: 0,
};
let saved: Map<string, string>;

beforeEach(() => {
  vi.resetAllMocks();
  saved = new Map();
  api.getItem.mockImplementation(async (key: string) => saved.get(key) ?? null);
  api.setItem.mockImplementation(async (key: string, value: string) => {
    saved.set(key, value);
  });
  api.removeItem.mockImplementation(async (key: string) => {
    saved.delete(key);
  });
});

describe("active session identity checks under the workout write lock", () => {
  it("allows only one of two new screens to claim an empty session slot", async () => {
    const newer = { ...session, workoutId: "pull" };
    const results = await Promise.allSettled([
      initializeActiveSession(session, null),
      initializeActiveSession(newer, null),
    ]);
    expect(results[0].status).toBe("fulfilled");
    expect(results[1]).toMatchObject({
      status: "rejected",
      reason: expect.any(ActiveSessionChangedError),
    });
    expect(JSON.parse(saved.get(key)!)).toEqual(session);
  });

  it("recovers an old start time against its original identity and then saves normally", async () => {
    const previous = { ...session, startedAt: "2026-09-01T18:00:00.000Z" };
    saved.set(key, JSON.stringify(previous));
    await initializeActiveSession(session, previous);
    const next = { ...session, restRemaining: 30 };
    await saveActiveSession(next);
    expect(await loadActiveSession()).toEqual(next);
    await clearActiveSession(next);
    expect(saved.has(key)).toBe(false);
  });

  it("does not resume or save a session another screen already ended", async () => {
    await initializeActiveSession(session, null);
    await clearActiveSession(session);
    await expect(
      initializeActiveSession(session, session),
    ).rejects.toBeInstanceOf(ActiveSessionChangedError);
    await expect(saveActiveSession(session)).rejects.toBeInstanceOf(
      ActiveSessionChangedError,
    );
    expect(saved.has(key)).toBe(false);
  });

  it("never overwrites or removes a newer session of the same workout", async () => {
    const newer = { ...session, startedAt: "2026-09-28T19:00:00.000Z" };
    await initializeActiveSession(newer, null);
    for (const operation of [
      () => initializeActiveSession(session, session),
      () => saveActiveSession(session),
      () => clearActiveSession(session),
    ]) {
      await expect(operation()).rejects.toBeInstanceOf(
        ActiveSessionChangedError,
      );
    }
    expect(JSON.parse(saved.get(key)!)).toEqual(newer);
  });

  it("can replace a recoverable orphan or unreadable session only during explicit initialization", async () => {
    const orphan = { ...session, workoutId: "deleted-template" };
    saved.set(key, JSON.stringify(orphan));
    await initializeActiveSession(session, orphan);
    expect(JSON.parse(saved.get(key)!)).toEqual(session);
    saved.set(key, "{damaged");
    await expect(saveActiveSession(session)).rejects.toBeInstanceOf(
      ActiveSessionChangedError,
    );
    expect(saved.get(key)).toBe("{damaged");
    await initializeActiveSession(session, null);
    expect(JSON.parse(saved.get(key)!)).toEqual(session);
  });
});
