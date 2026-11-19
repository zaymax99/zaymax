import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  createBackup,
  parseBackupContents,
  restoreBackup,
  type ZaymaxBackup,
} from "../lib/backup";
import { RETIRED_HEALTH_PREFERENCE_KEYS } from "../lib/retired-health-preferences";

const storage = vi.hoisted(() => ({
  getAllKeys: vi.fn(),
  multiGet: vi.fn(),
  multiRemove: vi.fn(),
  multiSet: vi.fn(),
}));
const files = vi.hoisted(() => ({
  write: vi.fn(),
  share: vi.fn(),
  info: vi.fn(),
  remove: vi.fn(),
}));

vi.mock("@react-native-async-storage/async-storage", () => ({
  default: storage,
}));
vi.mock("expo-document-picker", () => ({ getDocumentAsync: vi.fn() }));
vi.mock("expo-file-system/legacy", () => ({
  documentDirectory: "file:///test/",
  cacheDirectory: "file:///cache/",
  writeAsStringAsync: files.write,
  getInfoAsync: files.info,
  deleteAsync: files.remove,
}));
vi.mock("expo-sharing", () => ({
  isAvailableAsync: async () => true,
  shareAsync: files.share,
}));
vi.mock("react-native", () => ({ Platform: { OS: "ios" } }));

function backup(data: Record<string, string>): ZaymaxBackup {
  return {
    app: "Zaymax",
    version: 1,
    exportedAt: "2026-08-27T10:00:00.000Z",
    data,
  };
}

describe("backup restoration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    storage.getAllKeys.mockResolvedValue([]);
    storage.multiGet.mockResolvedValue([]);
    storage.multiRemove.mockResolvedValue(undefined);
    storage.multiSet.mockResolvedValue(undefined);
    files.info.mockResolvedValue({ exists: false });
    files.remove.mockResolvedValue(undefined);
  });

  it("does not restore a stale Apple Health connection flag", async () => {
    await restoreBackup(
      backup({
        "zaymax.workouts.builder.v1": "[]",
        [RETIRED_HEALTH_PREFERENCE_KEYS[0]]: "1",
        [RETIRED_HEALTH_PREFERENCE_KEYS[1]]: "1",
      }),
    );

    expect(storage.multiSet).toHaveBeenCalledWith([
      ["zaymax.workouts.builder.v1", "[]"],
    ]);
  });

  it.each(RETIRED_HEALTH_PREFERENCE_KEYS)(
    "accepts legacy marker %s only as a boolean flag",
    (key) => {
      for (const value of ["0", "1"]) {
        expect(
          parseBackupContents(JSON.stringify(backup({ [key]: value }))).data[
            key
          ],
        ).toBe(value);
      }
      for (const value of ["true", "[]", "health-records", ""]) {
        expect(() =>
          parseBackupContents(JSON.stringify(backup({ [key]: value }))),
        ).toThrow("invalid-backup");
      }
    },
  );

  it("does not export retired markers even when startup cleanup has not run", async () => {
    const profile = '{"onboardingCompleted":true}';
    storage.getAllKeys.mockResolvedValue([
      ...RETIRED_HEALTH_PREFERENCE_KEYS,
      "zaymax.profile.v1",
      "zaymax.workouts.builder.v1",
    ]);
    storage.multiGet.mockImplementation(async (keys: string[]) =>
      keys.map((key) => [
        key,
        key === "zaymax.profile.v1"
          ? profile
          : key === "zaymax.workouts.builder.v1"
            ? "[]"
            : "1",
      ]),
    );
    await createBackup();
    expect(parseBackupContents(files.write.mock.calls[0][1]).data).toEqual({
      "zaymax.profile.v1": profile,
      "zaymax.workouts.builder.v1": "[]",
    });
    expect(storage.multiGet).toHaveBeenCalledWith([
      "zaymax.profile.v1",
      "zaymax.workouts.builder.v1",
    ]);
  });

  it("removes old installed markers after restoring an older backup without changing its profile", async () => {
    storage.getAllKeys.mockResolvedValue([
      ...RETIRED_HEALTH_PREFERENCE_KEYS,
      "zaymax.profile.v1",
    ]);
    storage.multiGet.mockResolvedValue([
      ...RETIRED_HEALTH_PREFERENCE_KEYS.map((key) => [key, "1"]),
      ["zaymax.profile.v1", '{"onboardingCompleted":false}'],
    ]);
    const profile = '{"onboardingCompleted":true}';
    await restoreBackup(
      backup({
        "zaymax.profile.v1": profile,
        [RETIRED_HEALTH_PREFERENCE_KEYS[0]]: "1",
        [RETIRED_HEALTH_PREFERENCE_KEYS[1]]: "0",
      }),
    );
    expect(storage.multiSet).toHaveBeenCalledWith([
      ["zaymax.profile.v1", profile],
    ]);
    expect(storage.multiRemove).toHaveBeenCalledWith([
      ...RETIRED_HEALTH_PREFERENCE_KEYS,
    ]);
  });

  it("does not restore a device-only Lock Screen notification identifier", async () => {
    await restoreBackup(
      backup({
        "zaymax.reminders.v1": JSON.stringify([
          {
            id: "note-1",
            text: "Gym-Tasche mitnehmen",
            lockScreenPinned: true,
            lockScreenNotificationId: "old-device-notification",
          },
        ]),
      }),
    );

    expect(storage.multiSet).toHaveBeenCalledWith([
      [
        "zaymax.reminders.v1",
        JSON.stringify([
          {
            id: "note-1",
            text: "Gym-Tasche mitnehmen",
            lockScreenPinned: true,
          },
        ]),
      ],
    ]);
  });

  it("rolls back the previous local data when writing the backup fails", async () => {
    storage.getAllKeys.mockResolvedValue(["zaymax.workouts.builder.v1"]);
    storage.multiGet.mockResolvedValue([
      ["zaymax.workouts.builder.v1", "old-data"],
    ]);
    storage.multiSet
      .mockRejectedValueOnce(new Error("storage-full"))
      .mockResolvedValueOnce(undefined);

    await expect(
      restoreBackup(backup({ "zaymax.workouts.builder.v1": "[]" })),
    ).rejects.toThrow("storage-full");

    expect(storage.multiSet).toHaveBeenLastCalledWith([
      ["zaymax.workouts.builder.v1", "old-data"],
    ]);
  });

  it("rejects backups whose data payload is not a plain object", () => {
    expect(() =>
      parseBackupContents(
        JSON.stringify({
          app: "Zaymax",
          version: 1,
          exportedAt: "2026-08-27T10:00:00.000Z",
          data: [],
        }),
      ),
    ).toThrow("invalid-backup");
  });

  it("accepts a valid local-data backup", () => {
    expect(
      parseBackupContents(
        JSON.stringify({
          app: "Zaymax",
          version: 1,
          exportedAt: "2026-08-27T10:00:00.000Z",
          data: { "zaymax.settings.v1": '{"restSeconds":90}' },
        }),
      ).data,
    ).toEqual({ "zaymax.settings.v1": '{"restSeconds":90}' });
  });

  it("accepts legacy settings and every valid timer and sound preference", () => {
    const data = {
      "zaymax.settings.v1": JSON.stringify({
        restSeconds: 120,
        weightUnit: "lbs",
        hapticsEnabled: false,
        restTimerEnabled: false,
        soundsEnabled: true,
        soundTheme: "bloom",
        soundSetComplete: true,
        soundImprovement: false,
        soundRestComplete: true,
        soundWorkoutComplete: false,
        soundRestInBackground: true,
      }),
    };
    expect(parseBackupContents(JSON.stringify(backup(data))).data).toEqual(
      data,
    );
    const legacy = { "zaymax.settings.v1": '{"restSeconds":90}' };
    expect(parseBackupContents(JSON.stringify(backup(legacy))).data).toEqual(
      legacy,
    );
  });

  it.each([
    '{"hapticsEnabled":"false"}',
    '{"restTimerEnabled":"false"}',
    '{"soundsEnabled":1}',
    '{"soundTheme":"neon"}',
    '{"soundSetComplete":null}',
    '{"soundImprovement":"yes"}',
    '{"soundRestComplete":0}',
    '{"soundWorkoutComplete":{}}',
    '{"soundRestInBackground":"true"}',
  ])("rejects an invalid timer or sound settings payload: %s", (settings) => {
    expect(() =>
      parseBackupContents(
        JSON.stringify(backup({ "zaymax.settings.v1": settings })),
      ),
    ).toThrow("invalid-backup");
  });

  it.each([
    ["zaymax.workouts.builder.v1", "not-json"],
    ["zaymax.workouts.builder.v1", "{}"],
    [
      "zaymax.workouts.builder.v1",
      '[{"id":"a","title":"Plan","exercises":[null]}]',
    ],
    [
      "zaymax.workouts.builder.v1",
      '[{"id":"a","title":"Plan","exercises":[{"id":"e","name":"Press","sets":"3"}]}]',
    ],
    ["zaymax.workout-history.v1", '[{"id":"a"}]'],
    ["zaymax.reminders.v1", '[{"id":"a","text":9}]'],
    ["zaymax.settings.v1", '{"restSeconds":-10}'],
    ["zaymax.profile.v1", '{"birthDate":"1999-02-31"}'],
    ["zaymax.profile.v1", '{"birthDate":"1800-01-01"}'],
    ["zaymax.profile.v1", '{"birthDate":"2999-01-01"}'],
    ["zaymax.active-session.v1", '{"workoutId":"a","startedAt":"yesterday"}'],
    ["zaymax.language.v1", "es"],
    ["zaymax.training-days.v1", '["unknown"]'],
    ["zaymax.unknown.v99", "[]"],
  ])(
    "rejects invalid inner payload for %s before any storage operation",
    async (key, value) => {
      const invalid = backup({ [key]: value });
      expect(() => parseBackupContents(JSON.stringify(invalid))).toThrow(
        "invalid-backup",
      );
      await expect(restoreBackup(invalid)).rejects.toThrow("invalid-backup");
      expect(storage.getAllKeys).not.toHaveBeenCalled();
      expect(storage.multiSet).not.toHaveBeenCalled();
      expect(storage.multiRemove).not.toHaveBeenCalled();
    },
  );

  it("preserves supported legacy payloads without requiring newly added fields", () => {
    const data = {
      "zaymax.workouts.builder.v1": JSON.stringify([
        {
          id: "a",
          title: "Plan",
          exercises: [
            { id: "e", name: "Press", sets: 3, reps: 10, weightKg: 20.25 },
          ],
        },
      ]),
      "zaymax.workout-history.v1": JSON.stringify([
        {
          id: "h",
          workoutId: "a",
          workoutTitle: "Plan",
          completedAt: "2026-08-27T10:00:00Z",
          exercises: [
            {
              exerciseId: "e",
              name: "Press",
              sets: [{ setNumber: 1, reps: 10, weightKg: 20.25 }],
            },
          ],
        },
      ]),
      "zaymax.profile.v1": '{"onboardingCompleted":true}',
      "zaymax.language.v1": "pl",
      "zaymax.reminders.v1":
        '[{"id":"old-note","text":"Training","createdAt":"","updatedAt":""}]',
      "zaymax.birthday-celebration.v1": "2026-1999-07-10",
    };
    expect(parseBackupContents(JSON.stringify(backup(data))).data).toEqual(
      data,
    );
  });

  it("writes replacement data before deleting obsolete keys", async () => {
    storage.getAllKeys.mockResolvedValue([
      "zaymax.workouts.builder.v1",
      "zaymax.language.v1",
    ]);
    storage.multiGet.mockResolvedValue([
      ["zaymax.workouts.builder.v1", "[]"],
      ["zaymax.language.v1", "de"],
    ]);
    await restoreBackup(backup({ "zaymax.workouts.builder.v1": "[]" }));
    expect(storage.multiRemove).toHaveBeenCalledTimes(1);
    expect(storage.multiRemove).toHaveBeenCalledWith(["zaymax.language.v1"]);
    expect(storage.multiSet.mock.invocationCallOrder[0]).toBeLessThan(
      storage.multiRemove.mock.invocationCallOrder[0],
    );
  });

  it("does not delete original data when replacement and rollback writes both fail", async () => {
    const original = new Map([
      ["zaymax.workouts.builder.v1", "original-workouts"],
      ["zaymax.workout-history.v1", "original-history"],
    ]);
    storage.getAllKeys.mockResolvedValue([...original.keys()]);
    storage.multiGet.mockResolvedValue([...original.entries()]);
    storage.multiSet.mockRejectedValue(new Error("storage-full"));
    storage.multiRemove.mockImplementation(async (keys: string[]) => {
      keys.forEach((key) => original.delete(key));
    });
    await expect(
      restoreBackup(backup({ "zaymax.workouts.builder.v1": "[]" })),
    ).rejects.toThrow("storage-full");
    expect([...original.values()]).toEqual([
      "original-workouts",
      "original-history",
    ]);
    expect(storage.multiRemove).not.toHaveBeenCalled();
  });

  it("restores old values in place if removing obsolete keys fails", async () => {
    storage.getAllKeys.mockResolvedValue([
      "zaymax.workouts.builder.v1",
      "zaymax.language.v1",
    ]);
    storage.multiGet.mockResolvedValue([
      ["zaymax.workouts.builder.v1", "old-data"],
      ["zaymax.language.v1", "de"],
    ]);
    storage.multiRemove.mockRejectedValueOnce(new Error("remove-failed"));
    await expect(
      restoreBackup(backup({ "zaymax.workouts.builder.v1": "[]" })),
    ).rejects.toThrow("remove-failed");
    expect(storage.multiSet).toHaveBeenLastCalledWith([
      ["zaymax.workouts.builder.v1", "old-data"],
      ["zaymax.language.v1", "de"],
    ]);
    expect(storage.multiRemove).toHaveBeenCalledTimes(1);
  });

  it("restores a partial write and removes only keys introduced by the failed import", async () => {
    const originalEntries = [
      ["zaymax.workouts.builder.v1", "original-workouts"],
      ["zaymax.workout-history.v1", "original-history"],
    ] as [string, string][];
    const data = new Map(originalEntries);
    storage.getAllKeys.mockImplementation(async () => [...data.keys()]);
    storage.multiGet.mockImplementation(async (keys: string[]) =>
      keys.map((key) => [key, data.get(key) ?? null]),
    );
    storage.multiRemove.mockImplementation(async (keys: string[]) => {
      keys.forEach((key) => data.delete(key));
    });
    let writes = 0;
    storage.multiSet.mockImplementation(async (entries: [string, string][]) => {
      writes += 1;
      entries.forEach(([key, value]) => data.set(key, value));
      if (writes === 1) throw new Error("partial-write");
    });
    await expect(
      restoreBackup(
        backup({
          "zaymax.language.v1": "en",
          "zaymax.workouts.builder.v1": "[]",
        }),
      ),
    ).rejects.toThrow("partial-write");
    expect([...data.entries()]).toEqual(originalEntries);
    expect(storage.multiRemove).toHaveBeenCalledWith(["zaymax.language.v1"]);
  });

  it("accepts finite numeric values emitted by old uncapped editors", () => {
    const data = {
      "zaymax.workouts.builder.v1": JSON.stringify([
        {
          id: "a",
          title: "Legacy",
          exercises: [
            { id: "e", name: "Press", sets: 3, reps: 1000, weightKg: 5001 },
          ],
        },
      ]),
    };
    expect(parseBackupContents(JSON.stringify(backup(data))).data).toEqual(
      data,
    );
  });

  it.each([
    ["zaymax.workouts.builder.v1", "not-json"],
    ["zaymax.settings.v1", '{"restSeconds":-10}'],
    ["zaymax.unknown.v99", "[]"],
  ])(
    "does not claim a restorable export for unsupported local data: %s",
    async (key, value) => {
      storage.getAllKeys.mockResolvedValue([key]);
      storage.multiGet.mockResolvedValue([[key, value]]);
      await expect(createBackup()).rejects.toThrow("invalid-backup");
      expect(files.write).not.toHaveBeenCalled();
      expect(files.share).not.toHaveBeenCalled();
      expect(storage.multiSet).not.toHaveBeenCalled();
      expect(storage.multiRemove).not.toHaveBeenCalled();
    },
  );

  it("exports a file that passes the same validation as a subsequent import", async () => {
    storage.getAllKeys.mockResolvedValue([
      "zaymax.language.v1",
      "zaymax.workouts.builder.v1",
    ]);
    storage.multiGet.mockResolvedValue([
      ["zaymax.language.v1", "de"],
      ["zaymax.workouts.builder.v1", "[]"],
    ]);
    await createBackup();
    const contents = files.write.mock.calls[0][1];
    expect(parseBackupContents(contents).data).toEqual({
      "zaymax.language.v1": "de",
      "zaymax.workouts.builder.v1": "[]",
    });
    expect(files.share).toHaveBeenCalledOnce();
  });
});
