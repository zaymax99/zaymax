import { describe, expect, it, vi } from "vitest";
import { feedbackForCompletedSet } from "../lib/workout-feedback";
import type { ActiveSession } from "../lib/workouts";

vi.mock("@react-native-async-storage/async-storage", () => ({ default: {} }));

function session(): ActiveSession {
  return {
    workoutId: "w",
    startedAt: "2026-09-23T10:00:00Z",
    skippedExercises: {},
    activeElapsedSeconds: 0,
    setValues: { e: [{ reps: 10, weightKg: 20 }] },
    baselineSetValues: { e: [{ reps: 10, weightKg: 20 }] },
    completedSets: { e: [false] },
    restSeconds: 90,
    restRemaining: 0,
  };
}

describe("performed-set sound selection", () => {
  it("uses the quiet ordinary-set category without progress", () => {
    expect(feedbackForCompletedSet(session(), "e", 0, "kg")).toBe(
      "setComplete",
    );
  });
  it.each([0, -1, NaN, Infinity])(
    "never rewards invalid/empty reps %s",
    (reps) => {
      const s = session();
      s.setValues.e[0].reps = reps;
      expect(feedbackForCompletedSet(s, "e", 0, "kg")).toBeNull();
    },
  );
  it("does not reward a skipped exercise or nonexistent set", () => {
    const s = session();
    s.skippedExercises.e = true;
    expect(feedbackForCompletedSet(s, "e", 0, "kg")).toBeNull();
    expect(feedbackForCompletedSet(session(), "e", 8, "kg")).toBeNull();
  });
  it.each(["kg", "lbs"] as const)("rewards more reps/weight in %s", (unit) => {
    const s = session();
    s.setValues.e[0].reps = 11;
    expect(feedbackForCompletedSet(s, "e", 0, unit)).toBe("improvement");
    s.setValues.e[0] = { reps: 10, weightKg: 20.25 };
    expect(feedbackForCompletedSet(s, "e", 0, unit)).toBe("improvement");
  });
  it("rewards extra performed sets, not just adding unchecked rows", () => {
    const s = session();
    s.setValues.e.push({ reps: 10, weightKg: 20 });
    s.baselineSetValues.e.push({ reps: 10, weightKg: 20 });
    s.completedSets.e = [false, false];
    expect(feedbackForCompletedSet(s, "e", 1, "kg", 1)).toBe("setComplete");
    s.completedSets.e[0] = true;
    expect(feedbackForCompletedSet(s, "e", 1, "kg", 1)).toBe("improvement");
  });
});
