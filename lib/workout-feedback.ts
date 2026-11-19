import { gainsForSet, type ActiveSession, type WeightUnit } from "./workouts";

/** Reward performed sets, never a value edited or a set merely added. */
export function feedbackForCompletedSet(
  session: ActiveSession,
  exerciseId: string,
  setIndex: number,
  unit: WeightUnit,
  previousSetCount?: number,
): "setComplete" | "improvement" | null {
  const value = session.setValues[exerciseId]?.[setIndex];
  if (
    !value ||
    !Number.isFinite(value.reps) ||
    value.reps <= 0 ||
    session.skippedExercises[exerciseId]
  )
    return null;
  const baseline = session.baselineSetValues[exerciseId]?.[setIndex] ?? value;
  const gains = gainsForSet(value, baseline, unit);
  const countAfterChecking = (session.setValues[exerciseId] ?? []).filter(
    (set, index) =>
      set.reps > 0 &&
      (index === setIndex || session.completedSets[exerciseId]?.[index]),
  ).length;
  return gains.repsGain > 0 ||
    gains.weightGainKg > 0 ||
    (previousSetCount !== undefined &&
      previousSetCount > 0 &&
      countAfterChecking > previousSetCount)
    ? "improvement"
    : "setComplete";
}
