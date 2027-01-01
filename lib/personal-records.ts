import type {
  WorkoutHistoryEntry,
  WorkoutHistoryExercise,
  WeightUnit,
} from "./workouts";

/** A heavier top set than in any earlier recorded session of the exercise. */
export type WeightRecord = {
  exerciseId: string;
  name: string;
  weightKg: number;
  previousBestKg: number;
};

const normalizedName = (name: string) =>
  name.trim().toLocaleLowerCase("de-DE");

const displayValue = (kg: number, unit: WeightUnit) =>
  Number(((unit === "lbs" ? kg * 2.20462 : kg) || 0).toFixed(2));

function topWeightKg(sets: WorkoutHistoryExercise["sets"]) {
  return Math.max(
    0,
    ...sets
      // Unperformed draft sets in old backups are not performances.
      .filter((set) => Number.isFinite(set.reps) && set.reps > 0)
      .map((set) =>
        Number.isFinite(set.weightKg) ? Math.max(0, set.weightKg!) : 0,
      ),
  );
}

/**
 * New weight records of the session just finished, compared with all earlier
 * history (matched by exercise id or name, like the record flags). An
 * exercise needs at least one earlier weighted performance: the first time is
 * a start, not a record. Comparison uses the displayed unit so an unchanged
 * value converted back and forth never counts.
 */
export function findWeightRecords(
  history: readonly WorkoutHistoryEntry[],
  finished: readonly WorkoutHistoryExercise[],
  unit: WeightUnit = "kg",
): WeightRecord[] {
  const records: WeightRecord[] = [];
  for (const exercise of finished) {
    if (exercise.skipped || exercise.kind === "cardio") continue;
    const weightKg = topWeightKg(exercise.sets);
    if (weightKg <= 0) continue;
    const name = normalizedName(exercise.name);
    const previousBestKg = Math.max(
      0,
      ...history.flatMap((entry) =>
        entry.exercises
          .filter(
            (item) =>
              !item.skipped &&
              item.kind !== "cardio" &&
              (item.exerciseId === exercise.exerciseId ||
                normalizedName(item.name) === name),
          )
          .map((item) => topWeightKg(item.sets)),
      ),
    );
    if (previousBestKg <= 0) continue;
    if (displayValue(weightKg, unit) <= displayValue(previousBestKg, unit))
      continue;
    records.push({
      exerciseId: exercise.exerciseId,
      name: exercise.name,
      weightKg,
      previousBestKg,
    });
  }
  return records;
}
