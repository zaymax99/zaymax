import AsyncStorage from "@react-native-async-storage/async-storage";
import { normalizeProgression } from "./smart-progression";
import {
  formatCardioValues,
  isCardioExercise,
  normalizeCardioValues,
  normalizeCardioRecord,
  normalizeCardioGoals,
} from "./cardio";

import type { AppLanguage } from "@/lib/i18n";
import { createWorkoutDuplicate } from "./workout-duplication";
import {
  normalizeFeedbackSettings,
  type FeedbackSettings,
} from "./feedback-settings";

export type CardioValues = {
  durationSeconds: number;
  distanceKm?: number;
  inclinePercent?: number;
  speedKmh?: number;
};
export type ActiveCardioValue = CardioValues & {
  startedAt?: string;
  completed?: boolean;
};
export type Exercise = {
  id: string;
  name: string;
  kind?: "strength" | "cardio";
  cardio?: CardioValues;
  sets: number;
  reps: number;
  repsPerSet: number[];
  weightKg?: number;
  weightsPerSetKg: (number | null)[];
  note?: string;
};
export type Workout = {
  coachProgram?: {
    id: string;
    day?: import("./reminders").Weekday;
    level: import("./training-coach").CoachPreferences["level"];
  };
  id: string;
  title: string;
  exercises: Exercise[];
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
  lockedAt?: string;
};
export type ActiveSetValue = { reps: number; weightKg: number | null };
export type SetGains = { repsGain: number; weightGainKg: number };
export type ActiveSession = {
  substitutions?: Record<string, Exercise>;
  progressionSets?: Record<string, ActiveSetValue[]>;
  progressionCardio?: Record<string, CardioValues>;
  cardioValues?: Record<string, ActiveCardioValue>;
  workoutId: string;
  startedAt: string;
  activeElapsedSeconds: number;
  skippedExercises: Record<string, boolean>;
  completedSets: Record<string, boolean[]>;
  setValues: Record<string, ActiveSetValue[]>;
  baselineSetValues: Record<string, ActiveSetValue[]>;
  restSeconds: number;
  restRemaining: number;
  restEndsAt?: string;
};
export type ActiveSessionIdentity = Pick<
  ActiveSession,
  "workoutId" | "startedAt"
>;
export type WorkoutHistorySet = {
  setNumber: number;
  reps: number;
  weightKg?: number;
  repsGain?: number;
  weightGainKg?: number;
  repsPersonalBest?: boolean;
  weightPersonalBest?: boolean;
};
export type WorkoutHistoryExercise = {
  progressionSets?: ActiveSetValue[];
  progressionCardio?: CardioValues;
  kind?: "strength" | "cardio";
  cardio?: CardioValues;
  exerciseId: string;
  name: string;
  skipped?: boolean;
  sets: WorkoutHistorySet[];
};
export type WorkoutEffort = "leicht" | "gut" | "hart";
export type WorkoutHistoryEntry = {
  completedCardioCount?: number;
  cardioDurationSeconds?: number;
  cardioDistanceKm?: number;
  id: string;
  workoutId: string;
  workoutTitle: string;
  startedAt?: string;
  completedAt: string;
  durationSeconds?: number;
  totalVolumeKg?: number;
  completedSetCount?: number;
  improvementCount?: number;
  personalBestCount?: number;
  effort?: WorkoutEffort;
  exercises: WorkoutHistoryExercise[];
};
export type WeightUnit = "kg" | "lbs";
export type AppSettings = {
  smartProgression?: import("./smart-progression").ProgressionSettings;
  restSeconds: number;
  weightUnit: WeightUnit;
} & Partial<FeedbackSettings>;

const STORAGE_KEY = "zaymax.workouts.builder.v1";
const SESSION_KEY = "zaymax.active-session.v1";
const SETTINGS_KEY = "zaymax.settings.v1";
const HISTORY_KEY = "zaymax.workout-history.v1";

let workoutDataGeneration = 0;
let workoutDataTail: Promise<void> = Promise.resolve();

export class WorkoutDataChangedError extends Error {
  constructor() {
    super("workout-data-replaced");
    this.name = "WorkoutDataChangedError";
  }
}

export class ActiveSessionChangedError extends Error {
  constructor() {
    super("active-workout-changed");
    this.name = "ActiveSessionChangedError";
  }
}

export function getWorkoutDataGeneration() {
  return workoutDataGeneration;
}

/**
 * Serializes a raw-storage snapshot/replacement with all workout writes.
 * Do not call the queued workout writers from inside this exclusive callback.
 * Replacement invalidates old screen snapshots even if the replacement fails.
 */
export function runWorkoutDataTask<T>(
  task: () => Promise<T>,
  { replaceData = false }: { replaceData?: boolean } = {},
): Promise<T> {
  const next = workoutDataTail.then(() => {
    if (replaceData) workoutDataGeneration += 1;
    return task();
  });
  workoutDataTail = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

function writeWorkoutData(
  task: () => Promise<void>,
  expectedGeneration: number,
) {
  return runWorkoutDataTask(async () => {
    if (expectedGeneration !== workoutDataGeneration)
      throw new WorkoutDataChangedError();
    await task();
  });
}

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function finiteNumber(value: unknown, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function optionalString(value: unknown) {
  return typeof value === "string" && value ? value : undefined;
}

function optionalNonNegativeNumber(value: unknown) {
  if (value === undefined || value === null) return undefined;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : undefined;
}

function uniqueBy<T>(values: T[], keyFor: (value: T) => string) {
  const seen = new Set<string>();
  return values.filter((value) => {
    const key = keyFor(value);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function newestDateFirst(left: string, right: string) {
  // Legacy/imported dates may use different time-zone offsets or precision.
  // Keep unreadable records available, but never ahead of a known instant.
  const leftTime = Date.parse(left);
  const rightTime = Date.parse(right);
  if (!Number.isFinite(leftTime)) return Number.isFinite(rightTime) ? 1 : 0;
  if (!Number.isFinite(rightTime)) return -1;
  return rightTime - leftTime;
}

export function repsForSet(
  exercise: Pick<Exercise, "reps" | "repsPerSet">,
  setIndex: number,
) {
  return exercise.repsPerSet?.[setIndex] ?? exercise.reps ?? 0;
}

export function resizeRepsPerSet(
  exercise: Pick<Exercise, "reps" | "repsPerSet">,
  sets: number,
) {
  const safeSets = Math.max(0, Math.min(20, sets));
  const fallback = exercise.repsPerSet?.at(-1) ?? exercise.reps ?? 10;
  return Array.from(
    { length: safeSets },
    (_, index) => exercise.repsPerSet?.[index] ?? fallback,
  );
}

export function weightForSet(
  exercise: Pick<Exercise, "weightKg" | "weightsPerSetKg">,
  setIndex: number,
) {
  if (
    Array.isArray(exercise.weightsPerSetKg) &&
    setIndex < exercise.weightsPerSetKg.length
  ) {
    return exercise.weightsPerSetKg[setIndex] ?? undefined;
  }
  return exercise.weightKg;
}

export function resizeWeightsPerSet(
  exercise: Pick<Exercise, "weightKg" | "weightsPerSetKg">,
  sets: number,
) {
  const safeSets = Math.max(0, Math.min(20, sets));
  const existing = Array.isArray(exercise.weightsPerSetKg)
    ? exercise.weightsPerSetKg
    : [];
  const fallback = existing.length
    ? (existing.at(-1) ?? null)
    : (exercise.weightKg ?? null);
  return Array.from({ length: safeSets }, (_, index) =>
    index < existing.length ? (existing[index] ?? null) : fallback,
  );
}

function normalizeExercise(value: unknown): Exercise | null {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    !value.id ||
    typeof value.name !== "string"
  ) {
    return null;
  }

  const rawRepsPerSet = Array.isArray(value.repsPerSet)
    ? value.repsPerSet.map((reps) =>
        Math.max(0, Math.min(999, Math.round(finiteNumber(reps)))),
      )
    : [];
  const rawWeightsPerSet = Array.isArray(value.weightsPerSetKg)
    ? value.weightsPerSetKg.map((weight) => {
        if (weight === null || weight === undefined || weight === "")
          return null;
        const parsed = finiteNumber(weight, -1);
        return parsed >= 0 ? Math.min(5000, parsed) : null;
      })
    : [];
  const sets = Math.max(
    1,
    Math.min(
      20,
      Math.round(
        finiteNumber(
          value.sets,
          Math.max(rawRepsPerSet.length, rawWeightsPerSet.length, 1),
        ),
      ),
    ),
  );
  const reps = Math.max(
    0,
    Math.min(999, Math.round(finiteNumber(value.reps, rawRepsPerSet[0] ?? 10))),
  );
  const weight = optionalNonNegativeNumber(value.weightKg);
  const exercise: Exercise = {
    id: value.id,
    name: value.name,
    ...(value.kind === "cardio"
      ? {
          kind: "cardio" as const,
          cardio: normalizeCardioValues(value.cardio) ?? { durationSeconds: 0 },
        }
      : {}),
    sets,
    reps,
    repsPerSet: rawRepsPerSet,
    weightKg: weight === undefined ? undefined : Math.min(5000, weight),
    weightsPerSetKg: rawWeightsPerSet,
    note: optionalString(value.note),
  };
  const repsPerSet = resizeRepsPerSet(exercise, sets);
  const weightsPerSetKg = resizeWeightsPerSet(exercise, sets);
  return {
    ...exercise,
    sets,
    reps: repsPerSet[0] ?? (Number(exercise.reps) || 0),
    repsPerSet,
    weightKg: weightsPerSetKg[0] ?? undefined,
    weightsPerSetKg,
  };
}

function normalizeWorkout(value: unknown): Workout | null {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    !value.id ||
    typeof value.title !== "string" ||
    !Array.isArray(value.exercises)
  ) {
    return null;
  }

  const exercises = uniqueBy(
    value.exercises.flatMap((exercise) => {
      const normalized = normalizeExercise(exercise);
      return normalized ? [normalized] : [];
    }),
    (exercise) => exercise.id,
  );
  if (!exercises.length) return null;

  const now = new Date().toISOString();
  const updatedAt = optionalString(value.updatedAt) ?? now;
  return {
    id: value.id,
    title: value.title,
    ...(isRecord(value.coachProgram) &&
    typeof value.coachProgram.id === "string" &&
    ["beginner", "intermediate", "advanced"].includes(
      String(value.coachProgram.level),
    )
      ? {
          coachProgram: {
            id: value.coachProgram.id,
            level: value.coachProgram.level as
              | "beginner"
              | "intermediate"
              | "advanced",
            ...([
              "monday",
              "tuesday",
              "wednesday",
              "thursday",
              "friday",
              "saturday",
              "sunday",
            ].includes(String(value.coachProgram.day))
              ? { day: value.coachProgram.day as import("./reminders").Weekday }
              : {}),
          },
        }
      : {}),
    exercises,
    createdAt: optionalString(value.createdAt) ?? updatedAt,
    updatedAt,
    completedAt: optionalString(value.completedAt),
    lockedAt: optionalString(value.lockedAt),
  };
}

function normalizeActiveSetValue(value: unknown): ActiveSetValue | null {
  if (!isRecord(value)) return null;
  const reps = Number(value.reps);
  const weight = value.weightKg;
  if (!Number.isFinite(reps)) return null;
  if (
    weight !== null &&
    weight !== undefined &&
    !Number.isFinite(Number(weight))
  )
    return null;
  return {
    reps: Math.max(0, Math.min(999, Math.round(reps))),
    weightKg:
      weight === null || weight === undefined
        ? null
        : Math.max(0, Math.min(5000, Number(weight))),
  };
}

function normalizeSetValueRecord(
  value: unknown,
  retainedIndexes?: Map<string, number[]>,
) {
  if (!isRecord(value)) return {};
  return Object.fromEntries(
    Object.entries(value).flatMap(([exerciseId, entries]) => {
      if (!Array.isArray(entries)) return [];
      const indexes: number[] = [];
      const normalized = entries.slice(0, 20).flatMap((entry, index) => {
        const setValue = normalizeActiveSetValue(entry);
        if (setValue) indexes.push(index);
        return setValue ? [setValue] : [];
      });
      retainedIndexes?.set(exerciseId, indexes);
      return normalized.length ? [[exerciseId, normalized]] : [];
    }),
  ) as Record<string, ActiveSetValue[]>;
}

function normalizeCompletedSetRecord(value: unknown) {
  if (!isRecord(value)) return {};
  return Object.fromEntries(
    Object.entries(value).flatMap(([exerciseId, entries]) =>
      Array.isArray(entries)
        ? [[exerciseId, entries.slice(0, 20).map((entry) => entry === true)]]
        : [],
    ),
  ) as Record<string, boolean[]>;
}

function normalizeSkippedExerciseRecord(value: unknown) {
  if (!isRecord(value)) return {};
  return Object.fromEntries(
    Object.entries(value).flatMap(([exerciseId, skipped]) =>
      skipped === true ? [[exerciseId, true]] : [],
    ),
  ) as Record<string, boolean>;
}

function normalizeHistorySet(value: unknown): WorkoutHistorySet | null {
  if (!isRecord(value)) return null;
  const setNumber = Math.round(Number(value.setNumber));
  const reps = Math.round(Number(value.reps));
  if (!Number.isFinite(setNumber) || setNumber < 1 || !Number.isFinite(reps))
    return null;
  return {
    setNumber,
    reps: Math.max(0, reps),
    weightKg: optionalNonNegativeNumber(value.weightKg),
    repsGain: optionalNonNegativeNumber(value.repsGain),
    weightGainKg: optionalNonNegativeNumber(value.weightGainKg),
    repsPersonalBest:
      typeof value.repsPersonalBest === "boolean"
        ? value.repsPersonalBest
        : undefined,
    weightPersonalBest:
      typeof value.weightPersonalBest === "boolean"
        ? value.weightPersonalBest
        : undefined,
  };
}

function normalizeHistoryEntry(value: unknown): WorkoutHistoryEntry | null {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    !value.id ||
    typeof value.workoutId !== "string" ||
    typeof value.workoutTitle !== "string" ||
    typeof value.completedAt !== "string" ||
    !Array.isArray(value.exercises)
  ) {
    return null;
  }

  const exercises = value.exercises.flatMap((exercise) => {
    if (
      !isRecord(exercise) ||
      typeof exercise.exerciseId !== "string" ||
      typeof exercise.name !== "string" ||
      !Array.isArray(exercise.sets)
    ) {
      return [];
    }
    return [
      {
        exerciseId: exercise.exerciseId,
        name: exercise.name,
        ...(exercise.kind === "cardio"
          ? {
              kind: "cardio" as const,
              cardio: normalizeCardioValues(exercise.cardio),
            }
          : {}),
        skipped: exercise.skipped === true ? true : undefined,
        ...(Array.isArray(exercise.progressionSets)
          ? {
              progressionSets: exercise.progressionSets
                .map(normalizeActiveSetValue)
                .filter((set): set is ActiveSetValue => set !== null)
                .slice(0, 20),
            }
          : {}),
        ...(exercise.progressionCardio
          ? {
              progressionCardio: normalizeCardioValues(
                exercise.progressionCardio,
              ),
            }
          : {}),
        sets: exercise.sets.flatMap((set) => {
          const normalized = normalizeHistorySet(set);
          return normalized ? [normalized] : [];
        }),
      },
    ];
  });
  const effort =
    value.effort === "leicht" ||
    value.effort === "gut" ||
    value.effort === "hart"
      ? value.effort
      : undefined;
  return {
    id: value.id,
    workoutId: value.workoutId,
    workoutTitle: value.workoutTitle,
    startedAt: optionalString(value.startedAt),
    completedAt: value.completedAt,
    durationSeconds: optionalNonNegativeNumber(value.durationSeconds),
    totalVolumeKg: optionalNonNegativeNumber(value.totalVolumeKg),
    completedSetCount: optionalNonNegativeNumber(value.completedSetCount),
    completedCardioCount: optionalNonNegativeNumber(value.completedCardioCount),
    cardioDurationSeconds: optionalNonNegativeNumber(
      value.cardioDurationSeconds,
    ),
    cardioDistanceKm: optionalNonNegativeNumber(value.cardioDistanceKm),
    improvementCount: optionalNonNegativeNumber(value.improvementCount),
    personalBestCount: optionalNonNegativeNumber(value.personalBestCount),
    effort,
    exercises,
  };
}

export function setValuesForExercise(exercise: Exercise): ActiveSetValue[] {
  if (isCardioExercise(exercise)) return [];
  return Array.from({ length: exercise.sets }, (_, setIndex) => ({
    reps: repsForSet(exercise, setIndex),
    weightKg: weightForSet(exercise, setIndex) ?? null,
  }));
}

export function restoreExerciseSetValues(
  exercise: Exercise,
  resumedValues?: ActiveSetValue[],
): ActiveSetValue[] {
  if (isCardioExercise(exercise)) return [];
  // An active session owns its set count, including sets removed during training.
  const values = resumedValues?.length
    ? resumedValues.slice(0, 20)
    : setValuesForExercise(exercise);
  return values.map((value) => ({ ...value }));
}

export function weightGainInKg(
  valueKg: number | null | undefined,
  baselineKg: number | null | undefined,
  unit: WeightUnit = "kg",
) {
  // Compare the same two-decimal values the user sees. Converting an unchanged
  // displayed weight back from kg/lbs must not create a progress badge or record.
  const factor = unit === "lbs" ? 2.20462 : 1;
  const value = Number(((valueKg ?? 0) * factor).toFixed(2));
  const baseline = Number(((baselineKg ?? 0) * factor).toFixed(2));
  const gain = Math.max(0, Number((value - baseline).toFixed(2)));
  return toKg(gain, unit);
}

export function gainsForSet(
  value: ActiveSetValue,
  baseline: ActiveSetValue,
  unit: WeightUnit = "kg",
): SetGains {
  return {
    repsGain: Math.max(0, value.reps - baseline.reps),
    weightGainKg: weightGainInKg(value.weightKg, baseline.weightKg, unit),
  };
}

export function completedValuesForTemplate(
  exercise: Exercise,
  values: ActiveSetValue[],
  completed: boolean[],
) {
  const configured = setValuesForExercise(exercise);
  const lastCompletedIndex = values.reduce(
    (last, _, index) => (completed[index] ? index : last),
    -1,
  );
  const count = Math.max(
    Math.min(configured.length, values.length),
    lastCompletedIndex + 1,
  );
  const fallback = configured.at(-1) ?? {
    reps: exercise.reps,
    weightKg: exercise.weightKg ?? null,
  };
  return values.slice(0, count).map((value, setIndex) => ({
    ...(completed[setIndex] ? value : (configured[setIndex] ?? fallback)),
  }));
}

export async function loadWorkouts(): Promise<Workout[]> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return uniqueBy(
      parsed.flatMap((workout) => {
        const normalized = normalizeWorkout(workout);
        return normalized ? [normalized] : [];
      }),
      (workout) => workout.id,
    ).sort((a, b) => newestDateFirst(a.updatedAt, b.updatedAt));
  } catch {
    return [];
  }
}
export async function saveWorkouts(
  entries: Workout[],
  expectedGeneration = getWorkoutDataGeneration(),
) {
  const serialized = JSON.stringify(entries);
  await writeWorkoutData(
    () => AsyncStorage.setItem(STORAGE_KEY, serialized),
    expectedGeneration,
  );
}

function parseStoredArray(raw: string | null): unknown[] {
  if (raw === null) return [];
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) throw new Error("invalid-workout-storage");
  return parsed;
}

function workoutListForDisplay(stored: unknown[]): Workout[] {
  return uniqueBy(
    stored.flatMap((value) => {
      const workout = normalizeWorkout(value);
      return workout ? [workout] : [];
    }),
    (workout) => workout.id,
  ).sort((left, right) => newestDateFirst(left.updatedAt, right.updatedAt));
}

function storedWorkoutIndex(stored: unknown[], id: string) {
  const indexes = stored.flatMap((value, index) =>
    isRecord(value) && value.id === id ? [index] : [],
  );
  if (indexes.length > 1) throw new Error("ambiguous-workout-id");
  return indexes[0] ?? -1;
}

function assertWorkoutGeneration(expectedGeneration: number) {
  if (expectedGeneration !== getWorkoutDataGeneration())
    throw new WorkoutDataChangedError();
}

export function toggleWorkoutLock(
  id: string,
  expectedGeneration = getWorkoutDataGeneration(),
): Promise<{ status: "updated"; workouts: Workout[] } | { status: "missing" }> {
  return runWorkoutDataTask(async () => {
    assertWorkoutGeneration(expectedGeneration);
    const stored = parseStoredArray(await AsyncStorage.getItem(STORAGE_KEY));
    const index = storedWorkoutIndex(stored, id);
    if (index < 0) return { status: "missing" };
    const source = stored[index] as UnknownRecord;
    const next = {
      ...source,
      lockedAt: source.lockedAt ? undefined : new Date().toISOString(),
    };
    stored[index] = next;
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
    return { status: "updated", workouts: workoutListForDisplay(stored) };
  });
}

export function deleteWorkout(
  id: string,
  expectedGeneration = getWorkoutDataGeneration(),
): Promise<
  | { status: "deleted"; workouts: Workout[] }
  | { status: "missing" | "active" | "locked" }
> {
  return runWorkoutDataTask(async () => {
    assertWorkoutGeneration(expectedGeneration);
    const stored = parseStoredArray(await AsyncStorage.getItem(STORAGE_KEY));
    const index = storedWorkoutIndex(stored, id);
    if (index < 0) return { status: "missing" };
    // Read the identity directly: a recoverable session with damaged values
    // must still protect its template from deletion.
    const sessionRaw = await AsyncStorage.getItem(SESSION_KEY);
    const active: unknown = sessionRaw === null ? null : JSON.parse(sessionRaw);
    if (isRecord(active) && active.workoutId === id)
      return { status: "active" };
    if ((stored[index] as UnknownRecord).lockedAt) return { status: "locked" };
    stored.splice(index, 1);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
    return { status: "deleted", workouts: workoutListForDisplay(stored) };
  });
}

/** Updates only the edited template against the latest queued raw snapshot. */
export function upsertWorkout(
  workout: Workout,
  {
    mustExist = false,
    expectedGeneration = getWorkoutDataGeneration(),
  }: { mustExist?: boolean; expectedGeneration?: number } = {},
): Promise<
  | { status: "saved"; workouts: Workout[] }
  | { status: "missing" | "active" | "locked" }
> {
  // Capture the call-time draft, just as the other queued writers do.
  const draft: Workout = JSON.parse(JSON.stringify(workout));
  return runWorkoutDataTask(async () => {
    assertWorkoutGeneration(expectedGeneration);
    const stored = parseStoredArray(await AsyncStorage.getItem(STORAGE_KEY));
    const index = storedWorkoutIndex(stored, draft.id);
    if (mustExist && index < 0) return { status: "missing" };
    if (!mustExist && index >= 0) throw new Error("duplicate-workout-id");
    if (index >= 0) {
      const sessionRaw = await AsyncStorage.getItem(SESSION_KEY);
      const active: unknown =
        sessionRaw === null ? null : JSON.parse(sessionRaw);
      if (isRecord(active) && active.workoutId === draft.id)
        return { status: "active" };
      const original = stored[index] as UnknownRecord;
      if (original.lockedAt) return { status: "locked" };
      stored[index] = {
        ...original,
        ...draft,
        createdAt: original.createdAt ?? draft.createdAt,
        completedAt: draft.completedAt ?? original.completedAt,
        lockedAt: original.lockedAt,
      };
    } else {
      stored.unshift(draft);
    }
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
    return { status: "saved", workouts: workoutListForDisplay(stored) };
  });
}

/** Read/copy/write is one ordered operation, never a stale Home snapshot. */
export function duplicateWorkout(
  workoutId: string,
  language: AppLanguage,
  expectedGeneration = getWorkoutDataGeneration(),
): Promise<{ copy: Workout; workouts: Workout[] }> {
  return runWorkoutDataTask(async () => {
    if (expectedGeneration !== getWorkoutDataGeneration())
      throw new WorkoutDataChangedError();
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (raw === null) throw new Error("workout-not-found");
    const stored: unknown = JSON.parse(raw);
    if (!Array.isArray(stored)) throw new Error("invalid-workout-storage");
    const matches = stored.filter(
      (workout) => isRecord(workout) && workout.id === workoutId,
    );
    if (!matches.length) throw new Error("workout-not-found");
    if (matches.length !== 1) throw new Error("ambiguous-workout-id");
    const source = normalizeWorkout(matches[0]);
    if (!source) throw new Error("invalid-workout-template");
    // Reserve even IDs/titles from currently unreadable legacy records. They
    // remain stored, so a new copy must not collide with one of those records.
    const identities = stored.filter(isRecord).map((workout) => ({
      id: typeof workout.id === "string" ? workout.id : undefined,
      title: typeof workout.title === "string" ? workout.title : undefined,
      exercises: Array.isArray(workout.exercises)
        ? workout.exercises.filter(isRecord).map((exercise) => ({
            id: typeof exercise.id === "string" ? exercise.id : undefined,
          }))
        : [],
    }));
    const copy = createWorkoutDuplicate(source, identities, language, uid);
    // Normalization is for the new copy/UI only. Never migrate, clamp, filter
    // or strip unknown fields from existing originals as a copying side effect.
    const updated = [copy, ...stored];
    const workouts = uniqueBy(
      stored.flatMap((workout) => {
        const normalized = normalizeWorkout(workout);
        return normalized ? [normalized] : [];
      }),
      (workout) => workout.id,
    ).sort((a, b) => newestDateFirst(a.updatedAt, b.updatedAt));
    // A single-key write cannot leave history/session changes half-applied.
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    return { copy, workouts: [copy, ...workouts] };
  });
}
export async function loadActiveSession(): Promise<ActiveSession | null> {
  const raw = await AsyncStorage.getItem(SESSION_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (
      !isRecord(parsed) ||
      typeof parsed.workoutId !== "string" ||
      !parsed.workoutId ||
      typeof parsed.startedAt !== "string"
    ) {
      return null;
    }
    const retainedIndexes = new Map<string, number[]>();
    const setValues = normalizeSetValueRecord(
      parsed.setValues,
      retainedIndexes,
    );
    const completedSets = normalizeCompletedSetRecord(parsed.completedSets);
    const baselineSetValues = normalizeSetValueRecord(parsed.baselineSetValues);
    for (const [exerciseId, indexes] of retainedIndexes) {
      // Removing a damaged value must remove its own check and baseline too,
      // otherwise a later, unfinished set can become completed on resume.
      const checks = completedSets[exerciseId] ?? [];
      completedSets[exerciseId] = indexes.map(
        (index) => checks[index] === true,
      );
      const baselines = isRecord(parsed.baselineSetValues)
        ? parsed.baselineSetValues[exerciseId]
        : undefined;
      if (Array.isArray(baselines) && baselines.length > 0) {
        baselineSetValues[exerciseId] = indexes.map(
          (index, targetIndex) =>
            normalizeActiveSetValue(baselines[index]) ?? {
              ...setValues[exerciseId][targetIndex],
            },
        );
      }
    }
    return {
      workoutId: parsed.workoutId,
      startedAt: parsed.startedAt,
      activeElapsedSeconds: Math.max(
        0,
        Math.min(
          24 * 60 * 60,
          Math.floor(finiteNumber(parsed.activeElapsedSeconds)),
        ),
      ),
      skippedExercises: normalizeSkippedExerciseRecord(parsed.skippedExercises),
      completedSets,
      setValues,
      baselineSetValues,
      ...(isRecord(parsed.substitutions)
        ? {
            substitutions: Object.fromEntries(
              Object.entries(parsed.substitutions).flatMap(
                ([originalId, value]) => {
                  const replacement = normalizeExercise(value);
                  return replacement && replacement.id !== originalId
                    ? [[originalId, replacement]]
                    : [];
                },
              ),
            ),
          }
        : {}),
      ...(parsed.progressionSets
        ? { progressionSets: normalizeSetValueRecord(parsed.progressionSets) }
        : {}),
      ...(parsed.progressionCardio
        ? { progressionCardio: normalizeCardioGoals(parsed.progressionCardio) }
        : {}),
      ...(parsed.cardioValues
        ? { cardioValues: normalizeCardioRecord(parsed.cardioValues) }
        : {}),
      restSeconds: Math.max(
        15,
        Math.min(600, Math.round(finiteNumber(parsed.restSeconds, 90))),
      ),
      restRemaining: Math.max(
        0,
        Math.min(600, Math.round(finiteNumber(parsed.restRemaining))),
      ),
      restEndsAt: optionalString(parsed.restEndsAt),
    };
  } catch {
    return null;
  }
}
function isSameSession(
  current: ActiveSessionIdentity | null,
  expected: ActiveSessionIdentity | null,
) {
  return current === null || expected === null
    ? current === expected
    : current.workoutId === expected.workoutId &&
        current.startedAt === expected.startedAt;
}

/** Claim the exact snapshot used to prepare a new or recovered session. */
export async function initializeActiveSession(
  session: ActiveSession,
  previous: ActiveSessionIdentity | null,
  expectedGeneration = getWorkoutDataGeneration(),
) {
  const serialized = JSON.stringify(session);
  const expected = previous ? { ...previous } : null;
  await writeWorkoutData(async () => {
    if (!isSameSession(await loadActiveSession(), expected))
      throw new ActiveSessionChangedError();
    await AsyncStorage.setItem(SESSION_KEY, serialized);
  }, expectedGeneration);
}

/** An older screen must never recreate a finished session or replace a new one. */
export async function saveActiveSession(
  session: ActiveSession,
  expectedGeneration = getWorkoutDataGeneration(),
) {
  const serialized = JSON.stringify(session);
  const expected = {
    workoutId: session.workoutId,
    startedAt: session.startedAt,
  };
  await writeWorkoutData(async () => {
    if (!isSameSession(await loadActiveSession(), expected))
      throw new ActiveSessionChangedError();
    await AsyncStorage.setItem(SESSION_KEY, serialized);
  }, expectedGeneration);
}
export async function clearActiveSession(
  session: ActiveSessionIdentity,
  expectedGeneration = getWorkoutDataGeneration(),
) {
  const expected = { ...session };
  await writeWorkoutData(async () => {
    if (!isSameSession(await loadActiveSession(), expected))
      throw new ActiveSessionChangedError();
    await AsyncStorage.removeItem(SESSION_KEY);
  }, expectedGeneration);
}
export async function loadWorkoutHistory(): Promise<WorkoutHistoryEntry[]> {
  const raw = await AsyncStorage.getItem(HISTORY_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return uniqueBy(
      parsed.flatMap((entry) => {
        const normalized = normalizeHistoryEntry(entry);
        return normalized ? [normalized] : [];
      }),
      (entry) => entry.id,
    ).sort((a, b) => newestDateFirst(a.completedAt, b.completedAt));
  } catch {
    return [];
  }
}
export async function saveWorkoutHistory(
  entries: WorkoutHistoryEntry[],
  expectedGeneration = getWorkoutDataGeneration(),
) {
  const serialized = JSON.stringify(entries);
  await writeWorkoutData(
    () => AsyncStorage.setItem(HISTORY_KEY, serialized),
    expectedGeneration,
  );
}

export async function finalizeWorkoutStorage(
  workouts: Workout[],
  history: WorkoutHistoryEntry[],
  expectedGeneration = getWorkoutDataGeneration(),
) {
  const updatedEntries: [string, string][] = [
    [STORAGE_KEY, JSON.stringify(workouts)],
    [HISTORY_KEY, JSON.stringify(history)],
  ];
  return writeWorkoutData(async () => {
    const keys = [STORAGE_KEY, HISTORY_KEY, SESSION_KEY];
    const previousEntries = await AsyncStorage.multiGet(keys);
    await persistWorkoutCompletion(updatedEntries, previousEntries);
  }, expectedGeneration);
}

/** Commit one completed session without replacing unrelated, newer templates. */
export function finalizeCompletedWorkout(
  workout: Workout,
  entry: WorkoutHistoryEntry,
  expectedGeneration = getWorkoutDataGeneration(),
) {
  const capturedWorkout: Workout = JSON.parse(JSON.stringify(workout));
  const capturedEntry: WorkoutHistoryEntry = JSON.parse(JSON.stringify(entry));
  return writeWorkoutData(async () => {
    const previous = await AsyncStorage.multiGet([
      STORAGE_KEY,
      HISTORY_KEY,
      SESSION_KEY,
    ]);
    const snapshot = new Map(previous);
    const stored = parseStoredArray(snapshot.get(STORAGE_KEY) ?? null);
    const history = parseStoredArray(snapshot.get(HISTORY_KEY) ?? null);
    const sessionRaw = snapshot.get(SESSION_KEY);
    const active: unknown = sessionRaw ? JSON.parse(sessionRaw) : null;
    if (
      !isRecord(active) ||
      active.workoutId !== capturedEntry.workoutId ||
      active.startedAt !== capturedEntry.startedAt ||
      capturedWorkout.id !== capturedEntry.workoutId
    )
      throw new ActiveSessionChangedError();
    const index = storedWorkoutIndex(stored, capturedWorkout.id);
    if (index < 0) throw new Error("workout-not-found");
    if (
      history.some(
        (value) =>
          isRecord(value) &&
          (value.id === capturedEntry.id ||
            (value.workoutId === capturedEntry.workoutId &&
              value.startedAt === capturedEntry.startedAt)),
      )
    )
      throw new Error("workout-already-completed");
    const original = stored[index] as UnknownRecord;
    stored[index] = {
      ...original,
      ...capturedWorkout,
      createdAt: original.createdAt ?? capturedWorkout.createdAt,
      // Protection can be changed from Home while this session is open.
      lockedAt: original.lockedAt,
    };
    await persistWorkoutCompletion(
      [
        [STORAGE_KEY, JSON.stringify(stored)],
        [HISTORY_KEY, JSON.stringify([capturedEntry, ...history])],
      ],
      previous,
    );
  }, expectedGeneration);
}

async function persistWorkoutCompletion(
  updatedEntries: [string, string][],
  previousEntries: readonly (readonly [string, string | null])[],
) {
  try {
    await AsyncStorage.multiSet(updatedEntries);
    await AsyncStorage.removeItem(SESSION_KEY);
  } catch (error) {
    try {
      const rollbackEntries = previousEntries.flatMap(([key, value]) =>
        value === null ? [] : [[key, value] as [string, string]],
      );
      if (rollbackEntries.length) await AsyncStorage.multiSet(rollbackEntries);
      const previouslyAbsentKeys = previousEntries
        .filter((entry) => entry[1] === null)
        .map(([key]) => key);
      if (previouslyAbsentKeys.length)
        await AsyncStorage.multiRemove(previouslyAbsentKeys);
    } catch {
      // Keep the original write error so the UI reports the useful failure.
    }
    throw error;
  }
}

export async function loadSettings(): Promise<AppSettings> {
  const raw = await AsyncStorage.getItem(SETTINGS_KEY);
  if (!raw)
    return {
      restSeconds: 90,
      weightUnit: "kg",
      ...normalizeFeedbackSettings(),
    };
  try {
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      restSeconds: Math.min(
        600,
        Math.max(15, Number(parsed.restSeconds) || 90),
      ),
      weightUnit: parsed.weightUnit === "lbs" ? "lbs" : "kg",
      ...normalizeFeedbackSettings(parsed),
      ...(parsed.smartProgression
        ? { smartProgression: normalizeProgression(parsed.smartProgression) }
        : {}),
    };
  } catch {
    return {
      restSeconds: 90,
      weightUnit: "kg",
      ...normalizeFeedbackSettings(),
    };
  }
}
export async function saveSettings(settings: AppSettings) {
  await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}
export function displayWeight(
  weightKg: number | undefined,
  unit: WeightUnit,
  decimalComma = false,
) {
  if (weightKg === undefined || !Number.isFinite(weightKg)) return "";
  const value = unit === "lbs" ? weightKg * 2.20462 : weightKg;
  const text = String(Number(value.toFixed(2)));
  return `${decimalComma ? text.replace(".", ",") : text} ${unit}`;
}
export function toKg(value: number, unit: WeightUnit) {
  return unit === "lbs" ? value / 2.20462 : value;
}
export function uid() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}
export function emptyExercise(): Exercise {
  return {
    id: uid(),
    name: "",
    sets: 3,
    reps: 10,
    repsPerSet: [10, 10, 10],
    weightsPerSetKg: [null, null, null],
  };
}
export function formatDate(date: string, locale = "de-DE") {
  const parsed = new Date(date);
  if (!Number.isFinite(parsed.getTime())) return "—";
  return new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(parsed);
}
export function formatDateTime(date: string, locale = "de-DE") {
  const parsed = new Date(date);
  if (!Number.isFinite(parsed.getTime())) return "—";
  return new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(parsed);
}
export function exerciseSummary(
  exercise?: Exercise,
  unit: WeightUnit = "kg",
  language: AppLanguage = "de",
) {
  if (!exercise) {
    if (language === "de") return "Keine Übung";
    return language === "pl" ? "Brak ćwiczenia" : "No exercise";
  }
  if (isCardioExercise(exercise))
    return `Cardio · ${formatCardioValues(exercise.cardio ?? { durationSeconds: 0 }, language === "de" ? "de-DE" : language === "pl" ? "pl-PL" : "en-US")}`;
  const weights = resizeWeightsPerSet(exercise, exercise.sets);
  const hasWeight = weights.some(
    (weight) => typeof weight === "number" && weight > 0,
  );
  const weight = hasWeight
    ? ` · ${weights.map((value) => (value ? Number((unit === "lbs" ? value * 2.20462 : value).toFixed(2)) : "—")).join("/")} ${unit}`
    : "";
  const reps =
    exercise.repsPerSet.length && new Set(exercise.repsPerSet).size > 1
      ? exercise.repsPerSet.join("/")
      : String(repsForSet(exercise, 0));
  const setsLabel =
    language === "de" ? "Sätze" : language === "pl" ? "serie" : "sets";
  const repsLabel =
    language === "de" ? "Wdh." : language === "pl" ? "powt." : "reps";
  return `${exercise.sets} ${setsLabel} · ${reps} ${repsLabel}${weight}`;
}
