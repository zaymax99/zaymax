import { describe, expect, it } from "vitest";
import {
  normalizeProgression,
  progressCardio,
  progressStrength,
} from "../lib/smart-progression";
import type { Exercise, WorkoutHistoryEntry } from "../lib/workouts";

const exercise: Exercise = {
  id: "bench",
  name: "Bankdrücken",
  sets: 2,
  reps: 12,
  repsPerSet: [12, 12],
  weightsPerSetKg: [60, 60],
};
const settings = normalizeProgression({ enabled: true });
const plan = [
  { reps: 12, weightKg: 60 },
  { reps: 12, weightKg: 60 },
];
const entry: WorkoutHistoryEntry = {
  id: "last",
  workoutId: "workout",
  workoutTitle: "Workout",
  completedAt: "2026-01-01T10:00:00Z",
  effort: "gut",
  exercises: [
    {
      exerciseId: exercise.id,
      name: exercise.name,
      sets: plan.map((set, i) => ({ ...set, setNumber: i + 1 })),
    },
  ],
};

describe("smart progression", () => {
  it("is opt-in and increases loaded sets only after reaching the upper rep target", () => {
    expect(
      progressStrength(
        normalizeProgression(),
        [entry],
        "workout",
        exercise,
        plan,
        "kg",
      ),
    ).toBeUndefined();
    expect(
      progressStrength(settings, [entry], "workout", exercise, plan, "kg"),
    ).toEqual([
      { reps: 10, weightKg: 62.5 },
      { reps: 10, weightKg: 62.5 },
    ]);
  });
  it("holds hard workouts, partial workouts, edited plans and disabled strength", () => {
    expect(
      progressStrength(
        settings,
        [{ ...entry, effort: "hart" }],
        "workout",
        exercise,
        plan,
        "kg",
      ),
    ).toBeUndefined();
    expect(
      progressStrength(
        settings,
        [
          {
            ...entry,
            exercises: [
              { ...entry.exercises[0], sets: [entry.exercises[0].sets[0]] },
            ],
          },
        ],
        "workout",
        exercise,
        plan,
        "kg",
      ),
    ).toBeUndefined();
    expect(
      progressStrength(
        settings,
        [entry],
        "workout",
        exercise,
        [{ ...plan[0], weightKg: 65 }, plan[1]],
        "kg",
      ),
    ).toBeUndefined();
    expect(
      progressStrength(
        { ...settings, strength: false },
        [entry],
        "workout",
        exercise,
        plan,
        "kg",
      ),
    ).toBeUndefined();
  });
  it("reduces weight after two missed progression targets", () => {
    const missed = {
      ...entry,
      exercises: [
        {
          ...entry.exercises[0],
          progressionSets: plan.map((set) => ({ ...set, reps: 14 })),
        },
      ],
    };
    expect(
      progressStrength(
        settings,
        [missed, { ...missed, id: "older" }],
        "workout",
        exercise,
        plan,
        "kg",
      ),
    ).toEqual(plan.map((set) => ({ ...set, weightKg: 57.5 })));
  });
  it.each([
    [60, 2.5],
    [100, 5],
    [150, 7.5],
    [200, 10],
  ])("uses a real gym increment at %s kg", (weight, increment) => {
    const values = plan.map((set) => ({ ...set, weightKg: weight }));
    const previous = {
      ...entry,
      exercises: [
        {
          ...entry.exercises[0],
          sets: values.map((set, i) => ({ ...set, setNumber: i + 1 })),
        },
      ],
    };
    expect(
      progressStrength(settings, [previous], "workout", exercise, values, "kg"),
    ).toEqual(values.map(() => ({ reps: 10, weightKg: weight + increment })));
  });
  it.each([1.05, 5, 20, 30])(
    "adds repetitions when 2.5 kg would be too large at %s kg",
    (weight) => {
      const values = plan.map((set) => ({ ...set, weightKg: weight }));
      const previous = {
        ...entry,
        exercises: [
          {
            ...entry.exercises[0],
            sets: values.map((set, i) => ({ ...set, setNumber: i + 1 })),
          },
        ],
      };
      expect(
        progressStrength(
          settings,
          [previous],
          "workout",
          exercise,
          values,
          "kg",
        ),
      ).toEqual(values.map((set) => ({ ...set, reps: 13 })));
    },
  );
  it("can progress a lighter load after enough repetitions and uses pound increments in pound mode", () => {
    const values = plan.map((set) => ({ ...set, weightKg: 30, reps: 15 }));
    const previous = {
      ...entry,
      exercises: [
        {
          ...entry.exercises[0],
          sets: values.map((set, i) => ({ ...set, setNumber: i + 1 })),
        },
      ],
    };
    expect(
      progressStrength(settings, [previous], "workout", exercise, values, "kg"),
    ).toEqual(values.map(() => ({ reps: 10, weightKg: 32.5 })));
    const pounds = plan.map((set) => ({ ...set, weightKg: 100 / 2.20462 }));
    const past = {
      ...entry,
      exercises: [
        {
          ...entry.exercises[0],
          sets: pounds.map((set, i) => ({ ...set, setNumber: i + 1 })),
        },
      ],
    };
    const next = progressStrength(
      settings,
      [past],
      "workout",
      exercise,
      pounds,
      "lbs",
    )!;
    expect(next[0].weightKg! * 2.20462).toBeCloseTo(105, 4);
  });
  it("increases cardio duration while keeping the historical performance intact", () => {
    const run: Exercise = {
      ...exercise,
      kind: "cardio",
      cardio: { durationSeconds: 600, distanceKm: 1 },
    };
    const actual = { durationSeconds: 600, distanceKm: 1, inclinePercent: 3 };
    const history: WorkoutHistoryEntry[] = [
      {
        ...entry,
        exercises: [
          {
            exerciseId: run.id,
            name: run.name,
            kind: "cardio",
            sets: [],
            cardio: actual,
          },
        ],
      },
    ];
    expect(progressCardio(settings, history, "workout", run)).toEqual({
      ...actual,
      durationSeconds: 618,
    });
    expect(actual.durationSeconds).toBe(600);
    expect(
      progressCardio({ ...settings, cardio: false }, history, "workout", run),
    ).toBeUndefined();
    expect(
      progressCardio(
        settings,
        [{ ...history[0], effort: "hart" }],
        "workout",
        run,
      ),
    ).toEqual(actual);
  });
});
