import AsyncStorage from "@react-native-async-storage/async-storage";
import { runLocalDataTask } from "./local-data-operations";
import { getWorkoutDataGeneration, type Workout } from "./workouts";
import { getProfileGeneration } from "./profile-tasks";
import {
  loadProfile,
  normalizeProfile,
  recordProfileWeight,
  PROFILE_STORAGE_KEY,
  type UserProfile,
} from "./profile";
import {
  saveTrainingDaysAndPlan,
  TRAINING_DAYS_STORAGE_KEY,
} from "./training-streak-plan";
import { TRAINING_STREAK_PLAN_KEY } from "./training-streaks";
import type { Weekday } from "./reminders";

/** Save previewed plans and profile together; keep existing library and journal entries. */
export function saveCoachPlan(
  profile: UserProfile,
  plans: Workout[],
  days: Weekday[] | undefined,
  generation: number,
  profileGeneration: number,
) {
  return runLocalDataTask(async () => {
    if (
      generation !== getWorkoutDataGeneration() ||
      profileGeneration !== getProfileGeneration()
    )
      throw new Error("coach-data-replaced");
    const workoutKey = "zaymax.workouts.builder.v1";
    const keys = [
      workoutKey,
      PROFILE_STORAGE_KEY,
      ...(days ? [TRAINING_DAYS_STORAGE_KEY, TRAINING_STREAK_PLAN_KEY] : []),
    ];
    const previous = await AsyncStorage.multiGet(keys);
    const raw = previous[0][1];
    const existing: unknown = raw === null ? [] : JSON.parse(raw);
    if (!Array.isArray(existing)) throw new Error("invalid-workout-storage");
    const existingIds = new Set(existing.map((item) => item?.id));
    if (
      plans.some((plan) => existingIds.has(plan.id)) ||
      new Set(plans.map((plan) => plan.id)).size !== plans.length
    )
      throw new Error("duplicate-coach-plan");
    const latest = await loadProfile();
    const next = recordProfileWeight(
      normalizeProfile({
        ...latest,
        ...profile,
        weightHistory: latest.weightHistory ?? profile.weightHistory,
        onboardingCompleted: true,
        updatedAt: new Date().toISOString(),
      }),
    );
    try {
      const newPlans = days
        ? plans
        : plans.map((plan) => ({
            ...plan,
            coachProgram: plan.coachProgram
              ? { ...plan.coachProgram, day: undefined }
              : undefined,
          }));
      await AsyncStorage.multiSet([
        [workoutKey, JSON.stringify([...newPlans, ...existing])],
        [PROFILE_STORAGE_KEY, JSON.stringify(next)],
      ]);
      if (days) await saveTrainingDaysAndPlan(days);
    } catch (error) {
      try {
        const present = previous.filter(
          (pair): pair is [string, string] => pair[1] !== null,
        );
        if (present.length) await AsyncStorage.multiSet(present);
        const missing = previous
          .filter((pair) => pair[1] === null)
          .map((pair) => pair[0]);
        if (missing.length) await AsyncStorage.multiRemove(missing);
      } catch {
        /* Keep original failure; never report success. */
      }
      throw error;
    }
  });
}
