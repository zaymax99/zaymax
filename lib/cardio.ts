import type { ActiveCardioValue, CardioValues, Exercise } from "./workouts";

export const CARDIO_LIMITS = {
  durationSeconds: 86400,
  distanceKm: 1000,
  inclinePercent: 100,
  speedKmh: 60,
};
export function validCardioValues(value?: CardioValues) {
  return (
    !!value &&
    Object.entries(CARDIO_LIMITS).every(([key, limit]) => {
      const n = value[key as keyof CardioValues];
      return n === undefined
        ? key !== "durationSeconds"
        : Number.isFinite(n) && n >= 0 && n <= limit;
    })
  );
}
export function parseCardioInput(
  text: string,
  optional = false,
  multiplier = 1,
) {
  const clean = text.trim().replace(",", ".");
  if (!clean) return optional ? undefined : 0;
  return /^(\d+\.?\d*|\.\d+)$/.test(clean) ? Number(clean) * multiplier : NaN;
}
export function isCardioExercise(exercise: { kind?: string }) {
  return exercise.kind === "cardio";
}
export function normalizeCardioValues(
  value: unknown,
): CardioValues | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value))
    return undefined;
  const raw = value as Record<string, unknown>;
  const number = (key: keyof typeof CARDIO_LIMITS) => {
    const n = raw[key];
    return typeof n === "number" && Number.isFinite(n) && n >= 0
      ? Math.min(CARDIO_LIMITS[key], n)
      : undefined;
  };
  return {
    durationSeconds: Math.floor(number("durationSeconds") ?? 0),
    distanceKm: number("distanceKm"),
    inclinePercent: number("inclinePercent"),
    speedKmh: number("speedKmh"),
  };
}
export function isPerformedCardio(value?: CardioValues) {
  return (
    !!value &&
    Number.isFinite(value.durationSeconds) &&
    value.durationSeconds > 0 &&
    value.durationSeconds <= CARDIO_LIMITS.durationSeconds
  );
}
export function elapsedCardioSeconds(
  value?: ActiveCardioValue,
  now = Date.now(),
) {
  if (!value) return 0;
  const stored = normalizeCardioValues(value)?.durationSeconds ?? 0;
  const start = value.startedAt ? Date.parse(value.startedAt) : NaN;
  return Math.min(
    CARDIO_LIMITS.durationSeconds,
    stored +
      (!value.completed && Number.isFinite(start)
        ? Math.max(0, Math.floor((now - start) / 1000))
        : 0),
  );
}
export function pauseCardio(
  value: ActiveCardioValue,
  now = Date.now(),
): ActiveCardioValue {
  return {
    ...value,
    durationSeconds: elapsedCardioSeconds(value, now),
    startedAt: undefined,
  };
}
export function startCardio(
  value: ActiveCardioValue,
  now = Date.now(),
): ActiveCardioValue {
  if (value.startedAt && !value.completed) return value;
  return { ...value, completed: false, startedAt: new Date(now).toISOString() };
}
export function finishCardio(
  value: ActiveCardioValue,
  now = Date.now(),
): ActiveCardioValue {
  const paused = pauseCardio(value, now);
  return { ...paused, completed: isPerformedCardio(paused) };
}
export function createActiveCardioValue(exercise: Exercise): ActiveCardioValue {
  // A plan is a target, never evidence of a performed workout.
  return {
    durationSeconds: 0,
    inclinePercent: exercise.cardio?.inclinePercent,
    speedKmh: exercise.cardio?.speedKmh,
  };
}
export function normalizeCardioRecord(
  value: unknown,
): Record<string, ActiveCardioValue> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  let running = false;
  return Object.fromEntries(
    Object.entries(value).flatMap(([id, raw]) => {
      const values = normalizeCardioValues(raw);
      if (!values) return [];
      const item = raw as Record<string, unknown>;
      const completed = item.completed === true && isPerformedCardio(values);
      const startedAt =
        !completed &&
        !running &&
        typeof item.startedAt === "string" &&
        Number.isFinite(Date.parse(item.startedAt))
          ? item.startedAt
          : undefined;
      if (startedAt) running = true;
      return [[id, { ...values, completed, startedAt }]];
    }),
  );
}

/** Planned values have no started/completed state, even in old backups. */
export function normalizeCardioGoals(
  value: unknown,
): Record<string, CardioValues> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value).flatMap(([id, raw]) => {
      const goal = normalizeCardioValues(raw);
      return goal ? [[id, goal]] : [];
    }),
  );
}
export function formatCardioValues(value: CardioValues, locale = "de-DE") {
  const seconds = Math.max(0, Math.floor(value.durationSeconds));
  const parts = [
    `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")} min`,
  ];
  const format = (n: number) =>
    new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(n);
  if (value.distanceKm !== undefined)
    parts.push(`${format(value.distanceKm)} km`);
  if (value.speedKmh !== undefined)
    parts.push(`${format(value.speedKmh)} km/h`);
  if (value.inclinePercent !== undefined)
    parts.push(`${format(value.inclinePercent)} %`);
  return parts.join(" · ");
}
