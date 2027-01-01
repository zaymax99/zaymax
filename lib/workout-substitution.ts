import type {
  ActiveSession,
  Exercise,
  Workout,
  WorkoutHistoryEntry,
} from "./workouts";
import { findLastPerformedSet } from "./workout-history";
import { createActiveCardioValue, isCardioExercise } from "./cardio";
import {
  findCatalogExercise,
  type CatalogExercise,
  local,
} from "./training-coach";
import type { AppLanguage } from "./i18n";

export function withSubstitutions(
  workout: Workout,
  session?: ActiveSession | null,
): Workout {
  if (session?.workoutId !== workout.id || !session.substitutions)
    return workout;
  const usedIds = new Set(workout.exercises.map((exercise) => exercise.id));
  return {
    ...workout,
    exercises: workout.exercises.map((exercise) => {
      const replacements = session.substitutions!;
      if (!Object.prototype.hasOwnProperty.call(replacements, exercise.id))
        return exercise;
      const replacement = replacements[exercise.id];
      if (
        !replacement ||
        usedIds.has(replacement.id) ||
        !replacement.id.startsWith(`${exercise.id}:alternate:`) ||
        isCardioExercise(replacement) !== isCardioExercise(exercise)
      )
        return exercise;
      usedIds.add(replacement.id);
      return replacement;
    }),
  };
}
export function canSubstitute(session: ActiveSession, exercise: Exercise) {
  const cardio = session.cardioValues?.[exercise.id];
  // A stale selection from a just-dismissed menu must not create orphan sets.
  if (
    isCardioExercise(exercise)
      ? !cardio
      : (session.setValues[exercise.id]?.length ?? 0) === 0
  )
    return false;
  return (
    !session.skippedExercises[exercise.id] &&
    !(session.completedSets[exercise.id] ?? []).some(Boolean) &&
    !cardio?.startedAt &&
    !cardio?.completed &&
    !(cardio && cardio.durationSeconds > 0)
  );
}
export function substituteExercise(
  workout: Workout,
  session: ActiveSession,
  exerciseId: string,
  alternative: CatalogExercise,
  language: AppLanguage,
  history: readonly WorkoutHistoryEntry[] = [],
) {
  if (session.workoutId !== workout.id) return;
  const current = workout.exercises.find(
    (exercise) => exercise.id === exerciseId,
  );
  const catalog = current && findCatalogExercise(current.name);
  if (
    !current ||
    !catalog ||
    isCardioExercise(current) !== (catalog.movement === "cardio") ||
    catalog.movement !== alternative.movement ||
    catalog.id === alternative.id ||
    !canSubstitute(session, current)
  )
    return;
  const originalId =
    Object.entries(session.substitutions ?? {}).find(
      ([, exercise]) => exercise.id === current.id,
    )?.[0] ?? current.id;
  const id = `${originalId}:alternate:${alternative.id}`;
  if (workout.exercises.some((exercise) => exercise.id === id)) return;
  const replacement: Exercise = {
    ...current,
    id,
    name: local(alternative.name, language),
    note: local(alternative.cue, language),
    weightKg: undefined,
    weightsPerSetKg: Array(current.sets).fill(null),
    ...(isCardioExercise(current)
      ? { cardio: { durationSeconds: current.cardio?.durationSeconds ?? 0 } }
      : {}),
  };
  const values = isCardioExercise(replacement)
    ? []
    : replacement.repsPerSet.map((reps, index) => {
        const previous = findLastPerformedSet(
          history,
          workout.id,
          replacement,
          index + 1,
        );
        return previous
          ? {
              reps: Math.min(999, previous.reps),
              weightKg:
                previous.weightKg === undefined
                  ? null
                  : Math.min(5000, previous.weightKg),
            }
          : { reps, weightKg: null };
      });
  const omit = <T>(record: Record<string, T> | undefined) =>
    Object.fromEntries(
      Object.entries(record ?? {}).filter(([key]) => key !== exerciseId),
    );
  const next: ActiveSession = {
    ...session,
    substitutions: { ...session.substitutions, [originalId]: replacement },
    setValues: { ...omit(session.setValues), [id]: values },
    baselineSetValues: {
      ...omit(session.baselineSetValues),
      [id]: values.map((value) => ({ ...value })),
    },
    completedSets: {
      ...omit(session.completedSets),
      [id]: values.map(() => false),
    },
    skippedExercises: omit(session.skippedExercises),
    cardioValues: {
      ...omit(session.cardioValues),
      ...(isCardioExercise(replacement)
        ? { [id]: createActiveCardioValue(replacement) }
        : {}),
    },
    progressionSets: omit(session.progressionSets),
    progressionCardio: omit(session.progressionCardio),
  };
  return {
    workout: {
      ...workout,
      exercises: workout.exercises.map((exercise) =>
        exercise.id === exerciseId ? replacement : exercise,
      ),
    },
    session: next,
    exerciseId: id,
  };
}
