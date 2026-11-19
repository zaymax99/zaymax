import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  clearRetiredHealthPreferences,
  isRetiredHealthPreference,
  RETIRED_HEALTH_PREFERENCE_KEYS,
} from "../lib/retired-health-preferences";

const storage = vi.hoisted(() => ({ multiRemove: vi.fn() }));
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: storage,
}));

beforeEach(() => {
  storage.multiRemove.mockReset();
});

describe("retired Health preference cleanup", () => {
  it("removes only the two old local opt-in markers and is safe to repeat", async () => {
    const retained = new Map([
      ["zaymax.workouts.builder.v1", "workouts"],
      ["zaymax.workout-history.v1", "history"],
      ["zaymax.profile.v1", "manual-profile"],
      ["zaymax.settings.v1", "settings"],
      ["zaymax.reminders.v1", "journal"],
      ["another-app.preference", "unrelated"],
    ]);
    const data = new Map([
      ...retained,
      ...RETIRED_HEALTH_PREFERENCE_KEYS.map((key): [string, string] => [
        key,
        "1",
      ]),
    ]);
    storage.multiRemove.mockImplementation(async (keys: string[]) => {
      keys.forEach((key) => data.delete(key));
    });
    await clearRetiredHealthPreferences();
    await clearRetiredHealthPreferences();
    expect(data).toEqual(retained);
    expect(storage.multiRemove).toHaveBeenCalledTimes(2);
    expect(storage.multiRemove).toHaveBeenCalledWith([
      ...RETIRED_HEALTH_PREFERENCE_KEYS,
    ]);
  });

  it("does not treat arbitrary prefixed or profile keys as retired preferences", () => {
    RETIRED_HEALTH_PREFERENCE_KEYS.forEach((key) =>
      expect(isRetiredHealthPreference(key)).toBe(true),
    );
    expect(isRetiredHealthPreference("zaymax.health.other-data.v1")).toBe(
      false,
    );
    expect(isRetiredHealthPreference("zaymax.profile.v1")).toBe(false);
    expect(
      isRetiredHealthPreference(`${RETIRED_HEALTH_PREFERENCE_KEYS[0]}.extra`),
    ).toBe(false);
  });

  it("can retry after a storage failure without a permanent migration flag", async () => {
    storage.multiRemove
      .mockRejectedValueOnce(new Error("storage-busy"))
      .mockResolvedValueOnce(undefined);
    await expect(clearRetiredHealthPreferences()).rejects.toThrow(
      "storage-busy",
    );
    await expect(clearRetiredHealthPreferences()).resolves.toBeUndefined();
  });
});
