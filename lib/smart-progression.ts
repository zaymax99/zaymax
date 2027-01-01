import type {
  ActiveSetValue,
  CardioValues,
  Exercise,
  WeightUnit,
  WorkoutHistoryEntry,
} from "./workouts";
import { CARDIO_LIMITS, isPerformedCardio } from "./cardio";

export type ProgressionSettings = {
  enabled: boolean;
  mode: "gentle" | "balanced" | "ambitious";
  strength: boolean;
  cardio: boolean;
};

export function normalizeProgression(
  value?: Partial<ProgressionSettings> | null,
): ProgressionSettings {
  return {
    enabled: value?.enabled === true,
    mode:
      value?.mode === "gentle" || value?.mode === "ambitious"
        ? value.mode
        : "balanced",
    strength: value?.strength !== false,
    cardio: value?.cardio !== false,
  };
}

function performances(
  history: readonly WorkoutHistoryEntry[],
  workoutId: string,
  exercise: Exercise,
) {
  return history
    .filter((entry) => entry.workoutId === workoutId)
    .flatMap((entry) => {
      const match = entry.exercises.find(
        (item) =>
          item.exerciseId === exercise.id &&
          (item.kind ?? "strength") === (exercise.kind ?? "strength"),
      );
      return match && !match.skipped ? [{ entry, match }] : [];
    });
}

/** Use actual gym plate/stack increments, in the chosen display unit. */
const gymSteps = (unit: WeightUnit) =>
  unit === "lbs" ? [5, 10, 15, 20] : [2.5, 5, 7.5, 10];
const unitFactor = (unit: WeightUnit) => (unit === "lbs" ? 2.20462 : 1);

function gymStep(
  weightKg: number,
  unit: WeightUnit,
  maximumFraction: number,
  maximumStep = Infinity,
) {
  const factor = unitFactor(unit);
  const limit = Math.min(weightKg * factor * maximumFraction, maximumStep);
  return gymSteps(unit)
    .filter((step) => step <= limit + 0.000001)
    .at(-1);
}

function offsetWeight(weightKg: number, step: number, unit: WeightUnit) {
  return Number((weightKg + step / unitFactor(unit)).toFixed(6));
}

function addReps(value: ActiveSetValue, amount: number): ActiveSetValue {
  // Don't prescribe an ever-growing set when the next plate is too heavy.
  return {
    ...value,
    reps: Math.max(value.reps, Math.min(20, value.reps + amount)),
  };
}

export function progressStrength(
  settings: ProgressionSettings,
  history: readonly WorkoutHistoryEntry[],
  workoutId: string,
  exercise: Exercise,
  template: ActiveSetValue[],
  unit: WeightUnit,
): ActiveSetValue[] | undefined {
  if (!settings.enabled || !settings.strength || !template.length) return;
  const recent = performances(history, workoutId, exercise);
  const last = recent[0];
  if (!last || last.match.sets.length !== template.length) return;
  const sets = template.map((_, i) =>
    last.match.sets.find((set) => set.setNumber === i + 1),
  );
  if (sets.some((set) => !set || !Number.isFinite(set.reps) || set.reps <= 0))
    return;
  const achieved = sets.map((set) => ({
    reps: set!.reps,
    weightKg: set!.weightKg ?? null,
  }));
  // Respect manual template changes and keep the last actual performance as the baseline.
  if (
    template.some(
      (set, i) =>
        set.reps !== achieved[i].reps ||
        (set.weightKg ?? 0) !== (achieved[i].weightKg ?? 0),
    )
  )
    return;
  const target = last.match.progressionSets ?? template;
  const missed = (actual: typeof last.match, goals: ActiveSetValue[]) =>
    goals.some((goal, i) => {
      const set = actual.sets.find((item) => item.setNumber === i + 1);
      return (
        !set ||
        set.reps < goal.reps ||
        (set.weightKg ?? 0) + 0.0001 < (goal.weightKg ?? 0)
      );
    });
  if (missed(last.match, target)) {
    if (
      recent[1]?.match.progressionSets &&
      missed(recent[1].match, recent[1].match.progressionSets)
    ) {
      return achieved.map((set) => {
        if (!set.weightKg) return set;
        const step = gymStep(set.weightKg, unit, 0.05);
        return step !== undefined
          ? { ...set, weightKg: offsetWeight(set.weightKg, -step, unit) }
          : set;
      });
    }
    if (last.entry.effort === "hart") return achieved;
    return achieved.map((set, i) => ({
      ...set,
      reps: Math.max(
        set.reps,
        Math.min(target[i]?.reps ?? set.reps, set.reps + 2),
      ),
    }));
  }
  if (last.entry.effort === "hart") return;
  if (
    settings.mode === "gentle" &&
    last.entry.effort !== "leicht" &&
    (!recent[1] ||
      recent[1].entry.effort === "hart" ||
      missed(recent[1].match, recent[1].match.progressionSets ?? template))
  )
    return;
  const canIncreaseWeight = achieved.every(
    (set) => set.reps >= 12 && (set.weightKg ?? 0) > 0,
  );
  if (canIncreaseWeight) {
    const minWeight = Math.min(...achieved.map((set) => set.weightKg!));
    const minReps = Math.min(...achieved.map((set) => set.reps));
    // At higher repetitions, a slightly larger relative jump can be reasonable.
    const fraction =
      settings.mode === "ambitious" && last.entry.effort === "leicht"
        ? 0.075
        : 0.05;
    const normalStep = gymStep(
      minWeight,
      unit,
      fraction,
      settings.mode === "gentle" ? gymSteps(unit)[0] : Infinity,
    );
    // Higher reps can unlock the smallest available plate, never a much larger jump.
    const step =
      normalStep ??
      (minReps >= 15
        ? gymStep(
            minWeight,
            unit,
            minReps >= 18 && last.entry.effort === "leicht" ? 0.15 : 0.1,
            gymSteps(unit)[0],
          )
        : undefined);
    if (
      step !== undefined &&
      achieved.every((set) => offsetWeight(set.weightKg!, step, unit) <= 5000)
    ) {
      return achieved.map((set) => ({
        reps: 10,
        weightKg: offsetWeight(set.weightKg!, step, unit),
      }));
    }
  }
  return achieved.map((set) =>
    addReps(
      set,
      settings.mode === "ambitious" && last.entry.effort === "leicht" ? 2 : 1,
    ),
  );
}

export function progressCardio(
  settings: ProgressionSettings,
  history: readonly WorkoutHistoryEntry[],
  workoutId: string,
  exercise: Exercise,
): CardioValues | undefined {
  if (!settings.enabled || !settings.cardio) return;
  const last = performances(history, workoutId, exercise)[0];
  const actual = last?.match.cardio;
  if (!last || !actual || !isPerformedCardio(actual)) return;
  // On hard days keep the achieved level rather than falling back to an older plan.
  if (last.entry.effort === "hart") return { ...actual };
  const goal = last.match.progressionCardio ?? exercise.cardio;
  if (
    goal &&
    (actual.durationSeconds < goal.durationSeconds ||
      (actual.distanceKm ?? 0) < (goal.distanceKm ?? 0))
  )
    return { ...goal };
  const rate =
    settings.mode === "gentle"
      ? 0.02
      : settings.mode === "ambitious"
        ? 0.05
        : 0.03;
  // Only extend one target; keep the timer and performed distance at zero.
  return {
    durationSeconds: Math.min(
      CARDIO_LIMITS.durationSeconds,
      actual.durationSeconds +
        Math.max(1, Math.min(120, Math.floor(actual.durationSeconds * rate))),
    ),
    distanceKm: actual.distanceKm,
    inclinePercent: actual.inclinePercent,
    speedKmh: actual.speedKmh,
  };
}
