import type {
  CardioValues,
  WorkoutHistoryEntry,
  WorkoutHistorySet,
} from "./workouts";
import { isCardioExercise, isPerformedCardio } from "./cardio";

function isPerformedSet(set: WorkoutHistorySet) {
  return Number.isFinite(set.reps) && set.reps > 0;
}

export function hasPerformedStrength(entry: WorkoutHistoryEntry) {
  return entry.exercises.some(
    (exercise) =>
      !exercise.skipped &&
      !isCardioExercise(exercise) &&
      exercise.sets.some(isPerformedSet),
  );
}
export function hasPerformedWorkout(entry: WorkoutHistoryEntry) {
  return (
    hasPerformedStrength(entry) ||
    entry.exercises.some(
      (exercise) =>
        !exercise.skipped &&
        isCardioExercise(exercise) &&
        isPerformedCardio(exercise.cardio),
    )
  );
}

// History is loaded newest-first. A skipped exercise (or an unperformed set)
// does not replace the last real performance used by "Last time" and gains.
export function findLastPerformedSet(
  history: readonly WorkoutHistoryEntry[],
  workoutId: string,
  exercise: { id: string; name: string },
  setNumber: number,
): WorkoutHistorySet | undefined {
  const name = exercise.name.trim().toLocaleLowerCase("de-DE");
  for (const entry of history) {
    if (entry.workoutId !== workoutId) continue;
    const previous =
      entry.exercises.find((item) => item.exerciseId === exercise.id) ??
      entry.exercises.find(
        (item) => item.name.trim().toLocaleLowerCase("de-DE") === name,
      );
    if (!previous || previous.skipped || isCardioExercise(previous)) continue;
    const set = previous.sets.find(
      (item) => item.setNumber === setNumber && isPerformedSet(item),
    );
    if (set) return set;
  }
  return undefined;
}

const validSummary = (value: number | undefined) =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

export function findLastPerformedCardio(
  history: readonly WorkoutHistoryEntry[],
  workoutId: string,
  exercise: { id: string; name: string },
): CardioValues | undefined {
  const name = exercise.name.trim().toLocaleLowerCase("de-DE");
  for (const entry of history) {
    if (entry.workoutId !== workoutId) continue;
    const previous =
      entry.exercises.find((item) => item.exerciseId === exercise.id) ??
      entry.exercises.find(
        (item) =>
          item.name.trim().toLocaleLowerCase("de-DE") === name &&
          isCardioExercise(item),
      );
    if (
      previous &&
      !previous.skipped &&
      isCardioExercise(previous) &&
      isPerformedCardio(previous.cardio)
    )
      return previous.cardio;
  }
  return undefined;
}

// Older releases saved the individual sets without summary fields. Derive
// missing totals for display only; never rewrite the user's original history.
export function withHistorySummary(
  entry: WorkoutHistoryEntry,
): WorkoutHistoryEntry {
  const sets = entry.exercises.flatMap((exercise) =>
    exercise.skipped || isCardioExercise(exercise)
      ? []
      : exercise.sets.filter(isPerformedSet),
  );
  const cardio = entry.exercises.filter(
    (exercise) =>
      !exercise.skipped &&
      isCardioExercise(exercise) &&
      isPerformedCardio(exercise.cardio),
  );
  const volume = sets.reduce((total, set) => {
    const reps = Number.isFinite(set.reps) ? Math.max(0, set.reps) : 0;
    const weight = Number.isFinite(set.weightKg)
      ? Math.max(0, set.weightKg!)
      : 0;
    return total + reps * weight;
  }, 0);
  return {
    ...entry,
    completedCardioCount: cardio.length,
    cardioDurationSeconds: cardio.reduce(
      (sum, exercise) => sum + exercise.cardio!.durationSeconds,
      0,
    ),
    cardioDistanceKm: cardio.some(
      (exercise) => exercise.cardio!.distanceKm !== undefined,
    )
      ? cardio.reduce(
          (sum, exercise) => sum + (exercise.cardio!.distanceKm ?? 0),
          0,
        )
      : undefined,
    totalVolumeKg: validSummary(entry.totalVolumeKg)
      ? entry.totalVolumeKg
      : Math.round(volume * 100) / 100,
    completedSetCount: validSummary(entry.completedSetCount)
      ? entry.completedSetCount
      : sets.length,
    improvementCount: validSummary(entry.improvementCount)
      ? entry.improvementCount
      : sets.filter(
          (set) => (set.repsGain ?? 0) > 0 || (set.weightGainKg ?? 0) > 0,
        ).length,
    personalBestCount: validSummary(entry.personalBestCount)
      ? entry.personalBestCount
      : sets.reduce(
          (count, set) =>
            count +
            Number(Boolean(set.repsPersonalBest)) +
            Number(Boolean(set.weightPersonalBest)),
          0,
        ),
  };
}

export function formatHistoryVolume(value: number, locale: string) {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(
    value,
  );
}
