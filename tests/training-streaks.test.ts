import { afterAll, describe, expect, it } from "vitest";

import {
  calculateTrainingStreak,
  createTrainingStreakPlan,
  isTrainingStreakPlan,
  reviseTrainingStreakPlan,
  type TrainingStreakPlan,
} from "../lib/training-streaks";
import type { WorkoutHistoryEntry } from "../lib/workouts";

const originalTimezone = process.env.TZ;
process.env.TZ = "Europe/Berlin";
afterAll(() => {
  process.env.TZ = originalTimezone;
});

const at = (date: string) => new Date(`${date}T12:00:00`);
function workout(
  date: string,
  patch: Partial<WorkoutHistoryEntry> = {},
): WorkoutHistoryEntry {
  return {
    id: date,
    workoutId: "a",
    workoutTitle: "Training",
    startedAt: `${date}T11:59:55`,
    completedAt: `${date}T12:00:00`,
    exercises: [
      { exerciseId: "x", name: "One set", sets: [{ setNumber: 1, reps: 1 }] },
    ],
    ...patch,
  };
}
const plan = (
  days: Parameters<typeof createTrainingStreakPlan>[0],
  date = "2026-09-21",
) => createTrainingStreakPlan(days, at(date));

describe("scheduled training streaks", () => {
  it("shows today while pending, then the next future scheduled day once completed", () => {
    const schedule = plan(["monday", "wednesday"]);
    expect(
      calculateTrainingStreak([], schedule, at("2026-09-21")).nextTrainingDate,
    ).toBe("2026-09-21");
    expect(
      calculateTrainingStreak(
        [workout("2026-09-21")],
        schedule,
        at("2026-09-21"),
      ).nextTrainingDate,
    ).toBe("2026-09-23");
    expect(
      calculateTrainingStreak([], schedule, at("2026-09-22")).nextTrainingDate,
    ).toBe("2026-09-23");
  });
  it("uses tomorrow's revised days without erasing today's pending obligation", () => {
    const revised = reviseTrainingStreakPlan(
      plan(["monday"]),
      ["friday"],
      at("2026-09-21"),
    );
    expect(
      calculateTrainingStreak([], revised, at("2026-09-21")).nextTrainingDate,
    ).toBe("2026-09-21");
    expect(
      calculateTrainingStreak(
        [workout("2026-09-21")],
        revised,
        at("2026-09-21"),
      ).nextTrainingDate,
    ).toBe("2026-09-25");
  });
  it("returns no next day for empty or disabled future schedules", () => {
    expect(
      calculateTrainingStreak([], plan([]), at("2026-09-21")).nextTrainingDate,
    ).toBeNull();
    const revised = reviseTrainingStreakPlan(
      plan(["monday"]),
      [],
      at("2026-09-21"),
    );
    expect(
      calculateTrainingStreak(
        [workout("2026-09-21")],
        revised,
        at("2026-09-21"),
      ).nextTrainingDate,
    ).toBeNull();
  });
  it("jumps over an empty revision and honors a later future opt-in", () => {
    const future: TrainingStreakPlan = {
      version: 1,
      revisions: [
        { effectiveFrom: "2026-09-21", days: [] },
        { effectiveFrom: "2026-10-01", days: ["monday"] },
      ],
    };
    expect(
      calculateTrainingStreak([], future, at("2026-09-23")).nextTrainingDate,
    ).toBe("2026-10-05");
    expect(
      calculateTrainingStreak(
        [],
        plan(["monday"], "2026-10-01"),
        at("2026-09-23"),
      ).nextTrainingDate,
    ).toBe("2026-10-05");
  });
  it.each(["2026-03-29", "2026-10-25"])(
    "finds the next local date across the DST change on %s",
    (date) => {
      const schedule = plan(["sunday", "monday"], date);
      const day = new Date(`${date}T12:00:00`);
      const next = new Date(
        day.getFullYear(),
        day.getMonth(),
        day.getDate() + 1,
      );
      expect(
        calculateTrainingStreak([workout(date)], schedule, day)
          .nextTrainingDate,
      ).toBe(
        `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}-${String(next.getDate()).padStart(2, "0")}`,
      );
    },
  );
  it("counts a five-second completed workout with one performed rep; no minimum time or set count", () => {
    expect(
      calculateTrainingStreak(
        [workout("2026-09-21")],
        plan(["monday"]),
        at("2026-09-21"),
      ),
    ).toMatchObject({ current: 1, best: 1, today: "completed" });
  });
  it("does not count an empty completion, skipped exercise or a zero-rep set", () => {
    for (const exercises of [
      [],
      [
        {
          exerciseId: "x",
          name: "Skipped",
          skipped: true,
          sets: [{ setNumber: 1, reps: 10 }],
        },
      ],
      [{ exerciseId: "x", name: "Empty", sets: [{ setNumber: 1, reps: 0 }] }],
    ]) {
      expect(
        calculateTrainingStreak(
          [workout("2026-09-21", { exercises, completedSetCount: 99 })],
          plan(["monday"]),
          at("2026-09-21"),
        ).current,
      ).toBe(0);
    }
  });
  it("does not count active/aborted sessions absent from completed history", () => {
    expect(
      calculateTrainingStreak([], plan(["monday"]), at("2026-09-21")),
    ).toMatchObject({ current: 0, today: "pending" });
  });
  it("keeps a streak across rest days and leaves today's planned day open until midnight", () => {
    const schedule = plan(["monday", "wednesday"]);
    const history = [workout("2026-09-21")];
    expect(
      calculateTrainingStreak(history, schedule, at("2026-09-22")),
    ).toMatchObject({ current: 1, today: "unplanned" });
    expect(
      calculateTrainingStreak(
        history,
        schedule,
        new Date("2026-09-23T23:59:59"),
      ),
    ).toMatchObject({ current: 1, today: "pending" });
    expect(
      calculateTrainingStreak(
        history,
        schedule,
        new Date("2026-09-24T00:00:00"),
      ),
    ).toMatchObject({ current: 0, best: 1, lastMissedDate: "2026-09-23" });
  });
  it("credits only once per planned date and once per session id", () => {
    const history = [
      workout("2026-09-21", { id: "same" }),
      workout("2026-09-22", { id: "same" }),
      workout("2026-09-21", { id: "other" }),
    ];
    const result = calculateTrainingStreak(
      history.reverse(),
      plan(["monday", "tuesday"]),
      at("2026-09-22"),
    );
    expect(result).toMatchObject({
      current: 1,
      best: 1,
      today: "pending",
      creditedDates: ["2026-09-21"],
    });
  });
  it("does not credit a legacy double completion of the same session again after midnight", () => {
    const first = workout("2026-09-21", {
      id: "first-history-id",
      startedAt: "2026-09-21T23:50:00+02:00",
      completedAt: "2026-09-21T23:59:59+02:00",
    });
    const duplicate = {
      ...first,
      id: "second-history-id",
      completedAt: "2026-09-22T00:00:01+02:00",
    };
    const other = workout("2026-09-21", { id: "other-session" });
    for (const history of [
      [duplicate, first, other],
      [other, first, duplicate],
      [first, other, duplicate],
    ]) {
      expect(
        calculateTrainingStreak(
          history,
          plan(["monday", "tuesday"]),
          at("2026-09-22"),
        ),
      ).toMatchObject({
        current: 1,
        best: 1,
        today: "pending",
        creditedDates: ["2026-09-21"],
      });
    }
  });
  it("ignores missing or invalid legacy session starts without suppressing a valid completion", () => {
    const valid = workout("2026-09-22", { id: "valid" });
    const invalid = [undefined, "", "not-a-date"].map((startedAt, index) =>
      workout("2026-09-21", { id: `invalid-${index}`, startedAt }),
    );
    for (const history of [
      [...invalid, valid],
      [valid, ...invalid],
    ]) {
      expect(
        calculateTrainingStreak(
          history,
          plan(["monday", "tuesday"]),
          at("2026-09-22"),
        ),
      ).toMatchObject({
        current: 1,
        best: 1,
        today: "completed",
        creditedDates: ["2026-09-22"],
      });
    }
  });
  it("still credits separate sessions of one workout and different workouts with an equal start", () => {
    const first = workout("2026-09-21");
    for (const next of [
      workout("2026-09-22"),
      workout("2026-09-22", {
        workoutId: "b",
        startedAt: first.startedAt,
      }),
    ]) {
      expect(
        calculateTrainingStreak(
          [first, next],
          plan(["monday", "tuesday"]),
          at("2026-09-22"),
        ),
      ).toMatchObject({
        current: 2,
        creditedDates: ["2026-09-21", "2026-09-22"],
      });
    }
  });
  it("ignores unscheduled workouts without breaking or extending the series", () => {
    expect(
      calculateTrainingStreak(
        [workout("2026-09-21"), workout("2026-09-22"), workout("2026-09-23")],
        plan(["monday", "wednesday"]),
        at("2026-09-23"),
      ).current,
    ).toBe(2);
  });
  it("restarts after a missed planned day while retaining the best streak", () => {
    const schedule = plan(["monday", "tuesday", "wednesday", "thursday"]);
    expect(
      calculateTrainingStreak(
        [workout("2026-09-21"), workout("2026-09-22"), workout("2026-09-24")],
        schedule,
        at("2026-09-24"),
      ),
    ).toMatchObject({ current: 1, best: 2 });
  });
  it("starts a migration today, never at older historical training dates", () => {
    const result = calculateTrainingStreak(
      [workout("2026-09-14"), workout("2026-09-21")],
      plan(["monday"], "2026-09-23"),
      at("2026-09-23"),
    );
    expect(result).toMatchObject({
      current: 0,
      best: 0,
      startedOn: "2026-09-23",
      lastMissedDate: null,
    });
  });
  it("initial empty schedule starts only when the first actual days are chosen", () => {
    const empty = plan([]);
    expect(empty.revisions).toEqual([]);
    expect(
      reviseTrainingStreakPlan(empty, ["wednesday"], at("2026-09-23"))
        .revisions[0].effectiveFrom,
    ).toBe("2026-09-23");
  });
  it("cannot erase today's obligation by removing all planned days", () => {
    const changed = reviseTrainingStreakPlan(
      plan(["monday", "wednesday"]),
      [],
      at("2026-09-23"),
    );
    expect(changed.revisions[1]).toEqual({
      effectiveFrom: "2026-09-24",
      days: [],
    });
    expect(
      calculateTrainingStreak(
        [workout("2026-09-21")],
        changed,
        at("2026-09-23"),
      ),
    ).toMatchObject({ current: 1, today: "pending" });
    expect(
      calculateTrainingStreak(
        [workout("2026-09-21")],
        changed,
        at("2026-09-24"),
      ),
    ).toMatchObject({ current: 0, best: 1 });
  });
  it("replaces only tomorrow's pending revision on repeated same-day changes", () => {
    const first = reviseTrainingStreakPlan(
      plan(["monday"]),
      ["wednesday"],
      at("2026-09-21"),
    );
    const second = reviseTrainingStreakPlan(
      first,
      ["thursday"],
      at("2026-09-21"),
    );
    expect(second.revisions).toEqual([
      { effectiveFrom: "2026-09-21", days: ["monday"] },
      { effectiveFrom: "2026-09-22", days: ["thursday"] },
    ]);
  });
  it.each(["2026-03-28", "2026-10-24"])(
    "uses calendar dates across the DST change after %s",
    (start) => {
      const sunday = start === "2026-03-28" ? "2026-03-29" : "2026-10-25";
      const monday = start === "2026-03-28" ? "2026-03-30" : "2026-10-26";
      const schedule = plan(["saturday", "sunday", "monday"], start);
      expect(
        calculateTrainingStreak(
          [workout(start), workout(sunday), workout(monday)],
          schedule,
          at(monday),
        ).current,
      ).toBe(3);
    },
  );
  it("assigns a cross-midnight workout to its local completion day", () => {
    const entry = workout("2026-09-22", {
      startedAt: "2026-09-21T23:59:00+02:00",
      completedAt: "2026-09-22T00:01:00+02:00",
    });
    expect(
      calculateTrainingStreak([entry], plan(["tuesday"]), at("2026-09-22"))
        .creditedDates,
    ).toEqual(["2026-09-22"]);
  });
  it.each([undefined, "broken", "2026-09-21T13:00:00"])(
    "rejects missing/invalid/future starts: %s",
    (startedAt) => {
      expect(
        calculateTrainingStreak(
          [workout("2026-09-21", { startedAt })],
          plan(["monday"]),
          at("2026-09-21"),
        ).current,
      ).toBe(0);
    },
  );
  it("accepts same-instant start/finish and rejects future completions", () => {
    const equal = workout("2026-09-21", { startedAt: "2026-09-21T12:00:00" });
    expect(
      calculateTrainingStreak([equal], plan(["monday"]), at("2026-09-21"))
        .current,
    ).toBe(1);
    expect(
      calculateTrainingStreak(
        [equal],
        plan(["monday"]),
        new Date("2026-09-21T11:00:00"),
      ).current,
    ).toBe(0);
  });
  it("validates revision ordering, dates and unique known weekdays", () => {
    const invalid: unknown[] = [
      null,
      { version: 2, revisions: [] },
      {
        version: 1,
        revisions: [{ effectiveFrom: "2026-02-30", days: ["monday"] }],
      },
      {
        version: 1,
        revisions: [
          { effectiveFrom: "2026-09-21", days: ["monday", "monday"] },
        ],
      },
      {
        version: 1,
        revisions: [{ effectiveFrom: "2026-09-21", days: ["noday"] }],
      },
    ];
    for (const value of invalid)
      expect(isTrainingStreakPlan(value)).toBe(false);
    const unordered: TrainingStreakPlan = {
      version: 1,
      revisions: [
        { effectiveFrom: "2026-09-22", days: [] },
        { effectiveFrom: "2026-09-21", days: [] },
      ],
    };
    expect(isTrainingStreakPlan(unordered)).toBe(false);
  });
});
