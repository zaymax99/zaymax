import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  availableExercises,
  alternativesFor,
  chooseCoachWorkout,
  coachOptions,
  defaultCoach,
  exerciseCatalog,
  findCatalogExercise,
  generateTrainingPlan,
  monthlyProgress,
  normalizeCoach,
  nutritionEstimate,
  recommendedDays,
} from "../lib/training-coach";
import {
  getWorkoutDataGeneration,
  loadActiveSession,
  loadWorkouts,
  type ActiveSession,
} from "../lib/workouts";
import { getProfileGeneration } from "../lib/profile-tasks";
import { loadProfile, recordProfileWeight } from "../lib/profile";
import { saveCoachPlan } from "../lib/coach-storage";
import {
  substituteExercise,
  withSubstitutions,
} from "../lib/workout-substitution";
import { isValidBackupValue } from "../lib/backup-validation";

const storage = vi.hoisted(() => ({
  data: new Map<string, string>(),
  failSchedule: false,
}));
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: async (key: string) => storage.data.get(key) ?? null,
    setItem: async (key: string, value: string) => {
      storage.data.set(key, value);
    },
    multiGet: async (keys: string[]) =>
      keys.map((key) => [key, storage.data.get(key) ?? null]),
    multiSet: async (pairs: [string, string][]) => {
      for (const [key, value] of pairs) {
        storage.data.set(key, value);
        if (storage.failSchedule && key === "zaymax.training-days.v1") {
          storage.failSchedule = false;
          throw new Error("storage failure");
        }
      }
    },
    multiRemove: async (keys: string[]) =>
      keys.forEach((key) => storage.data.delete(key)),
  },
}));
vi.mock("../lib/local-data-operations", () => ({
  runLocalDataTask: (task: () => Promise<unknown>) => task(),
}));
const now = new Date(2026, 0, 5, 12);
let counter = 0;
const id = () => `id-${++counter}`;
beforeEach(() => {
  storage.data.clear();
  storage.failSchedule = false;
  counter = 0;
});

describe("training coach", () => {
  it("creates bounded plans for all goal, location, equipment, style and day combinations", () => {
    for (const goal of coachOptions.goal)
      for (const location of coachOptions.location)
        for (const equipment of coachOptions.equipment)
          for (const style of coachOptions.style)
            for (const days of coachOptions.days) {
              const coach = {
                ...defaultCoach,
                goal,
                location,
                equipment,
                style,
                days,
                minutes: 20 as const,
              };
              const plans = generateTrainingPlan(coach, "de", id, now);
              expect(plans).toHaveLength(days);
              expect(new Set(plans.map((plan) => plan.id)).size).toBe(days);
              expect(plans.map((plan) => plan.coachProgram?.day)).toEqual(
                recommendedDays(days),
              );
              const allowed = availableExercises(coach).map(
                (item) => item.name[0],
              );
              for (const plan of plans) {
                expect(plan.exercises.length).toBeGreaterThan(0);
                expect(
                  plan.exercises.every(
                    (exercise) =>
                      allowed.includes(exercise.name) &&
                      exercise.weightsPerSetKg.every(
                        (weight) => weight === null,
                      ),
                  ),
                ).toBe(true);
              }
              if (goal === "endurance")
                expect(
                  plans.some((plan) =>
                    plan.exercises.some(
                      (exercise) => exercise.kind === "cardio",
                    ),
                  ),
                ).toBe(true);
            }
  });
  it("rotates to the scheduled workout and then to a different completed workout", () => {
    const plans = generateTrainingPlan(defaultCoach, "de", id, now);
    expect(chooseCoachWorkout(plans, now)?.id).toBe(plans[0].id);
    const completed = plans.map((plan, index) => ({
      ...plan,
      completedAt: new Date(
        now.getTime() - (index ? 86400000 : 0),
      ).toISOString(),
    }));
    expect(chooseCoachWorkout(completed, now)?.id).not.toBe(plans[0].id);
  });
  it("prefers gym machines for every training goal, level and duration", () => {
    for (const goal of coachOptions.goal)
      for (const level of coachOptions.level)
        for (const minutes of coachOptions.minutes)
          for (const days of coachOptions.days)
            for (const style of ["mixed", "weights"] as const) {
              const plans = generateTrainingPlan(
                { ...defaultCoach, goal, level, minutes, days, style },
                "de",
                id,
                now,
              );
              const exercises = plans.flatMap((plan) => plan.exercises);
              const catalog = exercises.map(
                (exercise) =>
                  exerciseCatalog.find(
                    (item) => item.name[0] === exercise.name,
                  )!,
              );
              expect(
                catalog.every(
                  (item) => item.equipment === "gym" || item.id === "deadbug",
                ),
              ).toBe(true);
              expect(
                catalog.some((item) =>
                  ["press", "inclinepress", "flatpress"].includes(item.id),
                ),
              ).toBe(true);
              for (const plan of plans)
                expect(
                  new Set(plan.exercises.map((exercise) => exercise.name)).size,
                ).toBe(plan.exercises.length);
            }
  });
  it("provides flat and incline chest presses plus butterfly in a typical beginner program", () => {
    const plans = generateTrainingPlan(defaultCoach, "de", id, now);
    const names = plans.flatMap((plan) =>
      plan.exercises.map((exercise) => exercise.name),
    );
    expect(names).toEqual(
      expect.arrayContaining([
        "Brustpresse",
        "Schrägbrustpresse",
        "Brustpresse flach",
        "Butterfly",
        "Beinpresse",
        "Latzug",
        "Beinbeuger",
      ]),
    );
    expect(names).not.toContain("Kurzhantel-Floor-Press");
    const chest = findCatalogExercise("Brustpresse")!;
    expect(
      alternativesFor(chest, defaultCoach)
        .slice(0, 3)
        .map((item) => item.id),
    ).toEqual(expect.arrayContaining(["flatpress", "inclinepress", "pecdeck"]));
    expect(findCatalogExercise("Brustpresse schräg")?.id).toBe("inclinepress");
  });
  it("matches equipment and avoids unsupported movements for home, outdoors and calisthenics", () => {
    for (const level of coachOptions.level)
      for (const location of coachOptions.location)
        for (const equipment of coachOptions.equipment)
          for (const style of coachOptions.style)
            for (const minutes of coachOptions.minutes) {
              const coach = {
                ...defaultCoach,
                level,
                location,
                equipment,
                style,
                minutes,
                days: 4 as const,
                goal: "recomp" as const,
              };
              const allowed = availableExercises(coach).map(
                (item) => item.name[0],
              );
              const exercises = generateTrainingPlan(
                coach,
                "de",
                id,
                now,
              ).flatMap((plan) => plan.exercises);
              expect(
                exercises.every((exercise) => allowed.includes(exercise.name)),
              ).toBe(true);
              if (style === "bodyweight")
                expect(
                  exercises.every(
                    (exercise) =>
                      exercise.kind === "cardio" ||
                      ["none", "bar"].includes(
                        exerciseCatalog.find(
                          (item) => item.name[0] === exercise.name,
                        )!.equipment,
                      ),
                  ),
                ).toBe(true);
              if (level === "beginner")
                expect(
                  exercises.some(
                    (exercise) =>
                      exercise.name === "Klimmzüge" ||
                      exercise.name === "Liegestütze",
                  ),
                ).toBe(false);
            }
  });
  it("follows a changed journal schedule and adds cardio to short recomp plans", () => {
    const plans = generateTrainingPlan(
      { ...defaultCoach, goal: "recomp", minutes: 30 },
      "de",
      id,
      now,
    );
    expect(
      plans.every((plan) =>
        plan.exercises.some((exercise) => exercise.kind === "cardio"),
      ),
    ).toBe(true);
    const changedDays = ["tuesday", "thursday", "sunday"] as const;
    const tuesday = new Date(2026, 0, 6, 12);
    expect(chooseCoachWorkout(plans, tuesday, changedDays)?.id).toBe(
      plans[0].id,
    );
    const thursday = new Date(2026, 0, 8, 12);
    expect(chooseCoachWorkout(plans, thursday, changedDays)?.id).toBe(
      plans[1].id,
    );
  });
  it("keeps nutrition opt-in and suppresses unsuitable or incomplete estimates", () => {
    const coach = { ...defaultCoach, sex: "male" as const, nutrition: true };
    const estimate = nutritionEstimate(coach, 80, 180, 30)!;
    expect(estimate.resting).toBe(1800);
    expect(estimate.caloriesHigh).toBeGreaterThan(estimate.caloriesLow);
    expect(estimate.proteinLow).toBe(112);
    expect(
      nutritionEstimate({ ...coach, nutrition: false }, 80, 180, 30),
    ).toBeUndefined();
    expect(nutritionEstimate(coach, 80, 180, 16)).toBeUndefined();
    expect(nutritionEstimate(coach, 45, 180, 30)).toBeUndefined();
    expect(
      nutritionEstimate(
        { ...coach, sex: "female", activity: "low", goal: "fatLoss" },
        35,
        120,
        78,
      ),
    ).toBeUndefined();
    expect(
      nutritionEstimate({ ...coach, sex: "unspecified" }, 80, 180, 30),
    ).toBeUndefined();
    expect(normalizeCoach({ ...coach, days: 50 })).toBeUndefined();
  });
  it("records a single weight value per day and counts only the current month", () => {
    const profile = recordProfileWeight(
      { onboardingCompleted: true, weightKg: 80 },
      now,
    );
    expect(
      recordProfileWeight({ ...profile, weightKg: 81 }, now).weightHistory,
    ).toEqual([{ date: "2026-01-05", weightKg: 81 }]);
    expect(
      monthlyProgress(
        [
          {
            id: "a",
            workoutId: "w",
            workoutTitle: "W",
            completedAt: now.toISOString(),
            durationSeconds: 26,
            exercises: [
              {
                exerciseId: "bench",
                name: "Bankdrücken",
                sets: [{ setNumber: 1, reps: 10, weightKg: 20 }],
              },
            ],
          },
          {
            id: "b",
            workoutId: "w",
            workoutTitle: "W",
            completedAt: "2025-12-01T10:00:00Z",
            durationSeconds: 600,
            exercises: [
              {
                exerciseId: "bench",
                name: "Bankdrücken",
                sets: [{ setNumber: 1, reps: 10, weightKg: 20 }],
              },
            ],
          },
          {
            id: "empty",
            workoutId: "w",
            workoutTitle: "W",
            completedAt: now.toISOString(),
            durationSeconds: 600,
            exercises: [],
          },
        ],
        now,
      ),
    ).toMatchObject({ workouts: 1, minutes: 1 });
  });
  it("saves plans and profile alongside existing workouts and keeps valid backup data", async () => {
    const existing = generateTrainingPlan(defaultCoach, "de", id, now)[0];
    storage.data.set("zaymax.workouts.builder.v1", JSON.stringify([existing]));
    const plans = generateTrainingPlan(
      { ...defaultCoach, days: 2 },
      "de",
      id,
      now,
    );
    await saveCoachPlan(
      {
        onboardingCompleted: true,
        coach: defaultCoach,
        weightKg: 80,
        heightCm: 180,
      },
      plans,
      recommendedDays(2),
      getWorkoutDataGeneration(),
      getProfileGeneration(),
    );
    expect((await loadWorkouts()).map((workout) => workout.id)).toEqual(
      expect.arrayContaining([existing.id, ...plans.map((plan) => plan.id)]),
    );
    expect((await loadProfile()).coach).toEqual(defaultCoach);
    for (const [key, value] of storage.data)
      expect(isValidBackupValue(key, value), key).toBe(true);
    const before = new Map(storage.data);
    storage.failSchedule = true;
    await expect(
      saveCoachPlan(
        { onboardingCompleted: true, coach: defaultCoach },
        generateTrainingPlan(defaultCoach, "de", id, now),
        recommendedDays(3),
        getWorkoutDataGeneration(),
        getProfileGeneration(),
      ),
    ).rejects.toThrow();
    expect(storage.data).toEqual(before);
  });
});

describe("session-only substitutions", () => {
  it("replaces an untouched exercise and resumes it without changing the saved plan", async () => {
    const plan = generateTrainingPlan(
      {
        ...defaultCoach,
        location: "home",
        equipment: "none",
        style: "bodyweight",
      },
      "de",
      id,
      now,
    )[0];
    const original = plan.exercises[0];
    const alternative = exerciseCatalog.find((item) => item.id === "split")!;
    const session: ActiveSession = {
      workoutId: plan.id,
      startedAt: now.toISOString(),
      activeElapsedSeconds: 0,
      skippedExercises: {},
      setValues: { [original.id]: [{ reps: 8, weightKg: 50 }] },
      baselineSetValues: { [original.id]: [{ reps: 8, weightKg: 50 }] },
      completedSets: { [original.id]: [false] },
      restSeconds: 90,
      restRemaining: 0,
    };
    const result = substituteExercise(
      plan,
      session,
      original.id,
      alternative,
      "de",
    )!;
    expect(result.workout.exercises[0].name).toBe("Ausfallschritte");
    expect(result.session.setValues[original.id]).toBeUndefined();
    const previousAlternative = { ...result.workout.exercises[0] };
    const previousResult = substituteExercise(
      plan,
      session,
      original.id,
      alternative,
      "de",
      [
        {
          id: "last-alternative",
          workoutId: plan.id,
          workoutTitle: plan.title,
          completedAt: now.toISOString(),
          exercises: [
            {
              exerciseId: previousAlternative.id,
              name: previousAlternative.name,
              sets: [{ setNumber: 1, reps: 9, weightKg: 12.5 }],
            },
          ],
        },
      ],
    )!;
    expect(
      previousResult.session.setValues[previousResult.exerciseId][0],
    ).toEqual({ reps: 9, weightKg: 12.5 });
    expect(
      previousResult.session.baselineSetValues[previousResult.exerciseId][0],
    ).toEqual({ reps: 9, weightKg: 12.5 });
    // A second event from the old UI must not add another alternative to the session.
    expect(
      substituteExercise(plan, result.session, original.id, alternative, "de"),
    ).toBeUndefined();
    expect(
      withSubstitutions(plan, {
        ...result.session,
        substitutions: {
          [original.id]: {
            ...result.workout.exercises[0],
            id: plan.exercises[1].id,
          },
        },
      }).exercises[0].id,
    ).toBe(original.id);
    expect(
      result.session.setValues[result.exerciseId].every(
        (value) => value.weightKg === null,
      ),
    ).toBe(true);
    storage.data.set(
      "zaymax.active-session.v1",
      JSON.stringify(result.session),
    );
    const loaded = await loadActiveSession();
    expect(withSubstitutions(plan, loaded).exercises[0].name).toBe(
      "Ausfallschritte",
    );
    expect(plan.exercises[0].name).toBe("Kniebeuge");
    expect(
      isValidBackupValue(
        "zaymax.active-session.v1",
        JSON.stringify(result.session),
      ),
    ).toBe(true);
    expect(
      substituteExercise(
        plan,
        { ...session, completedSets: { [original.id]: [true] } },
        original.id,
        alternative,
        "de",
      ),
    ).toBeUndefined();
  });
});
