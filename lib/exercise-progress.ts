import type { WorkoutHistoryEntry, WorkoutHistoryExercise } from "./workouts";

/** One session of an exercise on its weight progress curve. */
export type ExerciseProgressPoint = {
  entryId: string;
  completedAt: string;
  /** Heaviest performed set of that session (the "top set"), in kg. */
  weightKg: number;
};

export type ExerciseTrend = {
  firstKg: number;
  lastKg: number;
  changeKg: number;
  direction: "up" | "down" | "flat";
};

const normalizeName = (name: string | undefined) =>
  (name ?? "").trim().toLocaleLowerCase("de-DE");

/**
 * Top-set weight of one logged exercise: the heaviest set that was actually
 * performed (reps > 0) with a positive, finite weight. Skipped exercises and
 * pure bodyweight sessions have no point on the weight curve.
 */
export function topSetWeightKg(
  exercise: WorkoutHistoryExercise,
): number | undefined {
  if (exercise.skipped || exercise.kind === "cardio") return undefined;
  let top: number | undefined;
  for (const set of exercise.sets) {
    if (!Number.isFinite(set.reps) || set.reps <= 0) continue;
    const weight = set.weightKg;
    if (typeof weight !== "number" || !Number.isFinite(weight) || weight <= 0)
      continue;
    if (top === undefined || weight > top) top = weight;
  }
  return top;
}

/**
 * Builds the working-weight series of one exercise, oldest to newest.
 *
 * `history` is newest-first (as loaded). An exercise matches by id or, for
 * renamed/re-created exercises, by its normalized name. `untilEntryId` cuts
 * the series at that session (inclusive) so an older session card shows the
 * progress up to that day; `limit` keeps only the most recent points.
 */
export function buildExerciseProgressSeries(
  history: readonly WorkoutHistoryEntry[],
  exercise: {
    exerciseId?: string;
    name?: string;
    kind?: "strength" | "cardio";
  },
  options: { untilEntryId?: string; limit?: number } = {},
): ExerciseProgressPoint[] {
  if (exercise.kind === "cardio") return [];
  const name = normalizeName(exercise.name);
  let start = 0;
  if (options.untilEntryId !== undefined) {
    start = history.findIndex((entry) => entry.id === options.untilEntryId);
    if (start < 0) return [];
  }
  const limit =
    options.limit !== undefined && Number.isFinite(options.limit)
      ? Math.max(0, Math.floor(options.limit))
      : Infinity;
  const newestFirst: ExerciseProgressPoint[] = [];
  for (let index = start; index < history.length; index += 1) {
    if (newestFirst.length >= limit) break;
    const entry = history[index];
    let top: number | undefined;
    for (const item of entry.exercises) {
      const matches =
        (exercise.exerciseId !== undefined &&
          item.exerciseId === exercise.exerciseId) ||
        (name !== "" && normalizeName(item.name) === name);
      if (!matches) continue;
      const weight = topSetWeightKg(item);
      if (weight !== undefined && (top === undefined || weight > top))
        top = weight;
    }
    if (top !== undefined) {
      newestFirst.push({
        entryId: entry.id,
        completedAt: entry.completedAt,
        weightKg: top,
      });
    }
  }
  return newestFirst.reverse();
}

/** First-to-last change of a series; undefined without any data point. */
export function describeExerciseTrend(
  weightsKg: readonly number[],
): ExerciseTrend | undefined {
  const values = weightsKg.filter((value) => Number.isFinite(value));
  if (!values.length) return undefined;
  const firstKg = values[0];
  const lastKg = values[values.length - 1];
  const changeKg = Math.round((lastKg - firstKg) * 100) / 100;
  return {
    firstKg,
    lastKg,
    changeKg,
    direction: changeKg > 0 ? "up" : changeKg < 0 ? "down" : "flat",
  };
}

/**
 * Maps values to sparkline coordinates inside a `width` x `height` box with
 * `padding` on every side. Higher values sit higher (smaller y). A single
 * value or a flat series is drawn on the vertical middle; a single value sits
 * at the right edge, where the newest point of a longer curve would be.
 */
export function sparklinePoints(
  values: readonly number[],
  {
    width,
    height,
    padding = 0,
  }: { width: number; height: number; padding?: number },
): { x: number; y: number }[] {
  if (!values.length) return [];
  const innerWidth = Math.max(0, width - padding * 2);
  const innerHeight = Math.max(0, height - padding * 2);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min;
  const step = values.length > 1 ? innerWidth / (values.length - 1) : 0;
  return values.map((value, index) => ({
    x: values.length > 1 ? padding + index * step : padding + innerWidth,
    y:
      range > 0
        ? padding + innerHeight - ((value - min) / range) * innerHeight
        : padding + innerHeight / 2,
  }));
}
