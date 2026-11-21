/**
 * Progressive-overload suggestion: when every planned set of an exercise was
 * done last time at (at least) its target reps with one straight weight, the
 * next session can carry a small step more. Pure logic, no storage access.
 */
export type WeightUnit = "kg" | "lbs";

export type PerformedSet = {
  setNumber?: number;
  reps: number;
  weightKg?: number | null;
};

export type TargetSet = { reps: number };

export type WeightSuggestion = {
  /** Suggested weight in kg (the storage unit). */
  weightKg: number;
  /** Suggested weight in the display unit, rounded to two decimals. */
  displayWeight: number;
  /** Step added on top of last time, in the display unit. */
  increment: number;
  /** Last time's straight-set weight in kg. */
  previousWeightKg: number;
};

const LBS_PER_KG = 2.20462;
const MAX_WEIGHT_KG = 5000;

const toDisplay = (kg: number, unit: WeightUnit) =>
  unit === "lbs" ? kg * LBS_PER_KG : kg;
const toKg = (value: number, unit: WeightUnit) =>
  unit === "lbs" ? value / LBS_PER_KG : value;
const round2 = (value: number) => Number(value.toFixed(2));

/**
 * A sensible small plate step. Light loads (typical dumbbells, cable stacks)
 * move in smaller jumps than barbell lifts.
 */
export function weightIncrement(displayWeight: number, unit: WeightUnit) {
  if (unit === "lbs") return displayWeight < 45 ? 2.5 : 5;
  return displayWeight < 20 ? 1 : 2.5;
}

function isPerformed(set: PerformedSet) {
  return Number.isFinite(set.reps) && set.reps > 0;
}

export function suggestNextWeight({
  lastSets,
  targets,
  unit,
}: {
  /** Sets performed in the most recent session of this exercise. */
  lastSets: readonly PerformedSet[];
  /** The planned sets for today (count and target reps). */
  targets: readonly TargetSet[];
  unit: WeightUnit;
}): WeightSuggestion | null {
  if (!targets.length) return null;
  const performed = lastSets
    .filter(isPerformed)
    .slice()
    .sort((a, b) => (a.setNumber ?? 0) - (b.setNumber ?? 0));
  // Every planned set must have been done last time.
  if (performed.length < targets.length) return null;
  const working = performed.slice(0, targets.length);
  const allTargetsHit = working.every(
    (set, index) => set.reps >= Math.max(1, targets[index].reps),
  );
  if (!allTargetsHit) return null;

  const weights = working.map((set) =>
    Number.isFinite(set.weightKg) ? Math.max(0, set.weightKg as number) : 0,
  );
  // Bodyweight / unloaded exercises: no weight to progress.
  if (weights.some((weight) => weight <= 0)) return null;
  // Only straight sets: a pyramid or drop set has no single "next" weight.
  const shownWeights = weights.map((weight) => round2(toDisplay(weight, unit)));
  if (shownWeights.some((weight) => weight !== shownWeights[0])) return null;

  const previousWeightKg = Math.max(...weights);
  const previousDisplay = shownWeights[0];
  const increment = weightIncrement(previousDisplay, unit);
  const displayWeight = round2(previousDisplay + increment);
  const weightKg = toKg(displayWeight, unit);
  if (weightKg > MAX_WEIGHT_KG) return null;
  return { weightKg, displayWeight, increment, previousWeightKg };
}

/**
 * True while at least one of the given open sets is still below the
 * suggestion, i.e. tapping it would change something.
 */
export function suggestionChangesSets(
  suggestion: WeightSuggestion,
  openWeightsKg: readonly (number | null | undefined)[],
  unit: WeightUnit,
) {
  return openWeightsKg.some(
    (weightKg) =>
      round2(toDisplay(Math.max(0, weightKg ?? 0), unit)) <
      suggestion.displayWeight,
  );
}

/** "22,5 kg" / "22.5 kg" in the user's decimal style. */
export function formatSuggestedWeight(
  suggestion: Pick<WeightSuggestion, "displayWeight">,
  unit: WeightUnit,
  decimalComma: boolean,
) {
  const value = String(round2(suggestion.displayWeight));
  return `${decimalComma ? value.replace(".", ",") : value} ${unit}`;
}
