import AsyncStorage from "@react-native-async-storage/async-storage";

import { runJournalTask } from "./journal-tasks";
import type { Weekday } from "./reminders";
import {
  createTrainingStreakPlan,
  isTrainingStreakPlan,
  normalizeStreakDays,
  reviseTrainingStreakPlan,
  TRAINING_STREAK_PLAN_KEY,
  type TrainingStreakPlan,
} from "./training-streaks";

export const TRAINING_DAYS_STORAGE_KEY = "zaymax.training-days.v1";

function parsedDays(raw: string | null): Weekday[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? normalizeStreakDays(value) : [];
  } catch {
    return [];
  }
}

function existingPlan(
  raw: string | null,
  previousDays: Weekday[],
  now: Date,
): TrainingStreakPlan {
  if (raw === null) return createTrainingStreakPlan(previousDays, now);
  const value: unknown = JSON.parse(raw);
  if (!isTrainingStreakPlan(value))
    throw new Error("Invalid stored streak plan");
  return value;
}

/** Owns its journal lock. Do not call from inside another journal/local-data task. */
export function loadTrainingStreakPlan(
  now = new Date(),
): Promise<TrainingStreakPlan> {
  return runJournalTask(async () => {
    const [rawPlan, rawDays] = await Promise.all([
      AsyncStorage.getItem(TRAINING_STREAK_PLAN_KEY),
      AsyncStorage.getItem(TRAINING_DAYS_STORAGE_KEY),
    ]);
    const plan = existingPlan(rawPlan, parsedDays(rawDays), now);
    if (rawPlan === null && plan.revisions.length) {
      await AsyncStorage.setItem(
        TRAINING_STREAK_PLAN_KEY,
        JSON.stringify(plan),
      );
    }
    return plan;
  });
}

/** Raw writer: caller already holds runJournalTask, like the journal day picker. */
export async function saveTrainingDaysAndPlan(
  days: Weekday[],
  now = new Date(),
) {
  const keys = [TRAINING_DAYS_STORAGE_KEY, TRAINING_STREAK_PLAN_KEY];
  const previous = await Promise.all(
    keys.map(async (key) => [key, await AsyncStorage.getItem(key)] as const),
  );
  const normalized = normalizeStreakDays(days);
  const plan = reviseTrainingStreakPlan(
    existingPlan(previous[1][1], parsedDays(previous[0][1]), now),
    normalized,
    now,
  );
  try {
    await AsyncStorage.multiSet([
      [TRAINING_DAYS_STORAGE_KEY, JSON.stringify(normalized)],
      [TRAINING_STREAK_PLAN_KEY, JSON.stringify(plan)],
    ]);
  } catch (error) {
    try {
      const retained = previous
        .filter((pair): pair is readonly [string, string] => pair[1] !== null)
        .map(([key, value]) => [key, value] as [string, string]);
      if (retained.length) await AsyncStorage.multiSet(retained);
      const absent = previous
        .filter((pair) => pair[1] === null)
        .map(([key]) => key);
      if (absent.length) await AsyncStorage.multiRemove(absent);
    } catch {
      /* Preserve the original storage failure; never report success. */
    }
    throw error;
  }
}
