import AsyncStorage from "@react-native-async-storage/async-storage";

/** Upgrade/backup compatibility only. There is no HealthKit access in this app. */
export const RETIRED_HEALTH_PREFERENCE_KEYS = [
  "zaymax.healthkit.steps.connected.v1",
  "zaymax.health.dashboard.requested.v1",
] as const;

export function isRetiredHealthPreference(key: string): boolean {
  return RETIRED_HEALTH_PREFERENCE_KEYS.some((retired) => retired === key);
}

/** Remove only the old local opt-in flags; never touch workouts or Apple data. */
export async function clearRetiredHealthPreferences(): Promise<void> {
  await AsyncStorage.multiRemove([...RETIRED_HEALTH_PREFERENCE_KEYS]);
}
