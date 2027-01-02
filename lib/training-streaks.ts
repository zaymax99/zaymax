import type { Weekday } from "./reminders";
import type { WorkoutHistoryEntry } from "./workouts";

export const TRAINING_STREAK_PLAN_KEY = "zaymax.training-streak-plan.v1";
export const STREAK_WEEKDAYS: readonly Weekday[] = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
];

export type TrainingStreakPlan = {
  version: 1;
  revisions: { effectiveFrom: string; days: Weekday[] }[];
};

export type TrainingStreak = {
  current: number;
  best: number;
  today: "unplanned" | "pending" | "completed";
  startedOn: string | null;
  plannedDays: Weekday[];
  creditedDates: string[];
  lastMissedDate: string | null;
  nextTrainingDate: string | null;
};

const DAY_MS = 86_400_000;

export function localTrainingDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function calendarDay(value: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  if (year < 1970 || year > 9999) return null;
  const ordinal = Date.UTC(year, month - 1, day) / DAY_MS;
  if (new Date(ordinal * DAY_MS).toISOString().slice(0, 10) !== value)
    return null;
  return ordinal;
}

function dateForDay(day: number): string {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

function nextScheduledDate(
  plan: TrainingStreakPlan,
  fromDay: number,
): string | null {
  for (let index = 0; index < plan.revisions.length; index += 1) {
    const revision = plan.revisions[index];
    const start = Math.max(fromDay, calendarDay(revision.effectiveFrom)!);
    const end =
      index + 1 < plan.revisions.length
        ? calendarDay(plan.revisions[index + 1].effectiveFrom)! - 1
        : calendarDay("9999-12-31")!;
    // Every non-empty weekly schedule has a match within seven calendar days.
    // Jump over empty revisions instead of iterating through years of rest days.
    if (!revision.days.length || start > end) continue;
    for (let day = start; day <= Math.min(end, start + 6); day += 1) {
      const weekday = STREAK_WEEKDAYS[new Date(day * DAY_MS).getUTCDay()];
      if (revision.days.includes(weekday)) return dateForDay(day);
    }
  }
  return null;
}

export function normalizeStreakDays(value: readonly unknown[]): Weekday[] {
  return STREAK_WEEKDAYS.filter((day) => value.includes(day));
}

export function isTrainingStreakPlan(
  value: unknown,
): value is TrainingStreakPlan {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const plan = value as Partial<TrainingStreakPlan>;
  if (
    plan.version !== 1 ||
    !Array.isArray(plan.revisions) ||
    plan.revisions.length > 10_000
  )
    return false;
  let previous = "";
  return plan.revisions.every((revision) => {
    if (
      !revision ||
      typeof revision !== "object" ||
      typeof revision.effectiveFrom !== "string" ||
      calendarDay(revision.effectiveFrom) === null ||
      revision.effectiveFrom <= previous ||
      !Array.isArray(revision.days) ||
      revision.days.length !== normalizeStreakDays(revision.days).length
    )
      return false;
    previous = revision.effectiveFrom;
    return true;
  });
}

/** First opt-in/migration starts today, never at the first historical workout. */
export function createTrainingStreakPlan(
  days: readonly Weekday[],
  now = new Date(),
): TrainingStreakPlan {
  const normalized = normalizeStreakDays(days);
  const today = localTrainingDate(now);
  if (calendarDay(today) === null) throw new Error("Invalid streak date");
  return {
    version: 1,
    revisions: normalized.length
      ? [{ effectiveFrom: today, days: normalized }]
      : [],
  };
}

/** A changed plan cannot erase today's obligation, including deselecting all days. */
export function reviseTrainingStreakPlan(
  plan: TrainingStreakPlan,
  days: readonly Weekday[],
  now = new Date(),
): TrainingStreakPlan {
  if (!isTrainingStreakPlan(plan)) throw new Error("Invalid streak plan");
  if (!plan.revisions.length) return createTrainingStreakPlan(days, now);
  const normalized = normalizeStreakDays(days);
  const last = plan.revisions[plan.revisions.length - 1];
  if (
    JSON.stringify(normalizeStreakDays(last.days)) ===
    JSON.stringify(normalized)
  )
    return plan;
  const today = calendarDay(localTrainingDate(now));
  if (today === null) throw new Error("Invalid streak date");
  const tomorrow = dateForDay(today + 1);
  // Also avoid backdating a revision if the clock/time zone moved backwards.
  const effectiveFrom =
    last.effectiveFrom > tomorrow ? last.effectiveFrom : tomorrow;
  const revisions = plan.revisions.filter(
    (revision) => revision.effectiveFrom < effectiveFrom,
  );
  return {
    version: 1,
    revisions: [...revisions, { effectiveFrom, days: normalized }],
  };
}

function qualifyingCompletion(
  entry: WorkoutHistoryEntry,
  nowMs: number,
): number | null {
  if (
    !entry ||
    !entry.id ||
    typeof entry.startedAt !== "string" ||
    typeof entry.completedAt !== "string"
  )
    return null;
  const started = Date.parse(entry.startedAt);
  const completed = Date.parse(entry.completedAt);
  if (
    !Number.isFinite(started) ||
    !Number.isFinite(completed) ||
    started > completed ||
    completed > nowMs
  )
    return null;
  if (
    !Array.isArray(entry.exercises) ||
    !entry.exercises.some(
      (exercise) =>
        exercise &&
        !exercise.skipped &&
        (exercise.kind === "cardio"
          ? !!exercise.cardio &&
            Number.isFinite(exercise.cardio.durationSeconds) &&
            exercise.cardio.durationSeconds > 0 &&
            exercise.cardio.durationSeconds <= 86400
          : Array.isArray(exercise.sets) &&
            exercise.sets.some(
              (set) => set && Number.isFinite(set.reps) && set.reps > 0,
            )),
    )
  )
    return null;
  return completed;
}

/** Derived only from completed history, never from active sessions or claimed counters. */
export function calculateTrainingStreak(
  history: readonly WorkoutHistoryEntry[],
  plan: TrainingStreakPlan,
  now = new Date(),
): TrainingStreak {
  const empty: TrainingStreak = {
    current: 0,
    best: 0,
    today: "unplanned",
    startedOn: null,
    plannedDays: [],
    creditedDates: [],
    lastMissedDate: null,
    nextTrainingDate: null,
  };
  if (
    !isTrainingStreakPlan(plan) ||
    !plan.revisions.length ||
    !Number.isFinite(now.getTime())
  )
    return empty;
  const todayKey = localTrainingDate(now);
  const today = calendarDay(todayKey);
  const start = calendarDay(plan.revisions[0].effectiveFrom);
  if (today === null || start === null) return empty;
  if (start > today)
    return { ...empty, nextTrainingDate: nextScheduledDate(plan, today) };
  const completionDates = new Set<string>();
  const seen = new Set<string>();
  const seenSessions = new Set<string>();
  const completions = history
    .flatMap((entry) => {
      const completed = qualifyingCompletion(entry, now.getTime());
      return completed === null ? [] : [{ entry, completed }];
    })
    .sort(
      (a, b) =>
        a.completed - b.completed || a.entry.id.localeCompare(b.entry.id),
    );
  for (const { entry, completed } of completions) {
    // Older duplicate completions can have different history IDs. Like the
    // completion writer, identify a session by its workout and start time.
    const sessionKey = JSON.stringify([entry.workoutId, entry.startedAt]);
    const duplicate = seen.has(entry.id) || seenSessions.has(sessionKey);
    seen.add(entry.id);
    seenSessions.add(sessionKey);
    if (duplicate) continue;
    completionDates.add(localTrainingDate(new Date(completed)));
  }
  const result: TrainingStreak = {
    ...empty,
    startedOn: plan.revisions[0].effectiveFrom,
  };
  let revisionIndex = 0;
  // Calendar ordinals, not 24h additions in local time: DST does not add/skip days.
  for (let day = start; day <= today; day += 1) {
    const key = dateForDay(day);
    while (
      revisionIndex + 1 < plan.revisions.length &&
      plan.revisions[revisionIndex + 1].effectiveFrom <= key
    )
      revisionIndex += 1;
    const days = plan.revisions[revisionIndex].days;
    if (day === today) result.plannedDays = [...days];
    const weekday = STREAK_WEEKDAYS[new Date(day * DAY_MS).getUTCDay()];
    if (!days.includes(weekday)) continue;
    if (completionDates.has(key)) {
      result.current += 1;
      result.best = Math.max(result.best, result.current);
      result.creditedDates.push(key);
      if (day === today) result.today = "completed";
    } else if (day === today) {
      result.today = "pending";
    } else {
      result.current = 0;
      result.lastMissedDate = key;
    }
  }
  result.nextTrainingDate = nextScheduledDate(
    plan,
    today + (result.today === "completed" ? 1 : 0),
  );
  return result;
}
