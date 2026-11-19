import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  finishPendingSettingsUpdates,
  refreshSettingsInOrder,
  runSettingsUpdate,
  updateSettings,
  updateSettingsIfCurrent,
} from "../lib/settings-updates";
import { loadSettings, runWorkoutDataTask } from "../lib/workouts";
import { DEFAULT_FEEDBACK_SETTINGS } from "../lib/feedback-settings";

const storage = vi.hoisted(() => ({
  getItem: vi.fn(),
  setItem: vi.fn(),
}));

vi.mock("@react-native-async-storage/async-storage", () => ({
  default: storage,
}));

describe("settings updates", () => {
  beforeEach(() => {
    let saved = JSON.stringify({ restSeconds: 90, weightUnit: "kg" });
    storage.getItem.mockReset().mockImplementation(async () => saved);
    storage.setItem.mockReset().mockImplementation(async (_key, value) => {
      saved = value;
    });
  });

  it("keeps both choices when rest time and unit change before storage responds", async () => {
    await Promise.all([
      updateSettings({ restSeconds: 30 }),
      updateSettings({ weightUnit: "lbs" }),
    ]);

    expect(await loadSettings()).toEqual({
      restSeconds: 30,
      weightUnit: "lbs",
      ...DEFAULT_FEEDBACK_SETTINGS,
    });
  });

  it("preserves the last tapped value when a setting changes rapidly", async () => {
    await Promise.all([
      updateSettings({ restSeconds: 30 }),
      updateSettings({ restSeconds: 120 }),
      updateSettings({ restSeconds: 60 }),
    ]);

    expect(await loadSettings()).toEqual({
      restSeconds: 60,
      weightUnit: "kg",
      ...DEFAULT_FEEDBACK_SETTINGS,
    });
  });

  it("rejects an old choice queued behind replacement and allows the next current choice", async () => {
    const replacement = runSettingsUpdate(() =>
      runWorkoutDataTask(
        async () => {
          await storage.setItem(
            "zaymax.settings.v1",
            JSON.stringify({ restSeconds: 180, weightUnit: "kg" }),
          );
        },
        { replaceData: true },
      ),
    );
    const oldChoice = updateSettings({ weightUnit: "lbs" });
    const rejected = expect(oldChoice).rejects.toThrow(
      "settings-data-replaced",
    );
    await replacement;
    await rejected;
    expect((await loadSettings()).weightUnit).toBe("kg");
    await updateSettings({ restSeconds: 30 });
    expect(await loadSettings()).toMatchObject({
      restSeconds: 30,
      weightUnit: "kg",
    });
  });

  it("rejects an old choice when data changes during its storage read", async () => {
    let release!: (value: string) => void;
    storage.getItem.mockImplementationOnce(
      () =>
        new Promise<string>((resolve) => {
          release = resolve;
        }),
    );
    const oldChoice = updateSettings({ weightUnit: "lbs" });
    const rejected = expect(oldChoice).rejects.toThrow(
      "settings-data-replaced",
    );
    await vi.waitFor(() => expect(release).toBeDefined());
    await runWorkoutDataTask(async () => undefined, { replaceData: true });
    release(JSON.stringify({ restSeconds: 90, weightUnit: "kg" }));
    await rejected;
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it("reports the generation captured when the ordered read starts", async () => {
    const onLoaded = vi.fn();
    await refreshSettingsInOrder(onLoaded, () => true);
    expect(onLoaded).toHaveBeenCalledWith(
      expect.any(Object),
      expect.any(Number),
    );
  });

  it("reports a failed write but still saves the following update", async () => {
    storage.setItem.mockRejectedValueOnce(new Error("storage unavailable"));
    const failed = updateSettings({ restSeconds: 30 });
    const following = updateSettings({ weightUnit: "lbs" });

    await expect(failed).rejects.toThrow("storage unavailable");
    await following;
    expect(await loadSettings()).toEqual({
      restSeconds: 90,
      weightUnit: "lbs",
      ...DEFAULT_FEEDBACK_SETTINGS,
    });
  });

  it("waits for pending preferences and language work before a data operation", async () => {
    const events: string[] = [];
    let release: (() => void) | undefined;
    const pending = runSettingsUpdate(async () => {
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      events.push("language saved");
    });
    const drained = finishPendingSettingsUpdates().then(() => {
      events.push("data operation");
    });

    await vi.waitFor(() => expect(release).toBeDefined());
    expect(events).toEqual([]);
    release!();
    await Promise.all([pending, drained]);
    expect(events).toEqual(["language saved", "data operation"]);
  });

  it("cannot overwrite a new choice with a slow initial settings snapshot", async () => {
    let release: ((value: string) => void) | undefined;
    storage.getItem.mockImplementationOnce(
      () =>
        new Promise<string>((resolve) => {
          release = resolve;
        }),
    );
    const visible: number[] = [];
    const initial = refreshSettingsInOrder(
      (settings) => visible.push(settings.restSeconds),
      () => true,
    );
    await vi.waitFor(() => expect(release).toBeDefined());
    const chosen = updateSettings({ restSeconds: 30 }).then(() =>
      visible.push(30),
    );
    expect(storage.setItem).not.toHaveBeenCalled();
    release!(JSON.stringify({ restSeconds: 90, weightUnit: "kg" }));
    await Promise.all([initial, chosen]);
    expect(visible).toEqual([90, 30]);
    expect((await loadSettings()).restSeconds).toBe(30);
  });

  it("ignores a settings snapshot from a screen that has lost focus", async () => {
    let release: ((value: string) => void) | undefined;
    storage.getItem.mockImplementationOnce(
      () =>
        new Promise<string>((resolve) => {
          release = resolve;
        }),
    );
    let focused = true;
    const onLoaded = vi.fn();
    const pending = refreshSettingsInOrder(onLoaded, () => focused);
    await vi.waitFor(() => expect(release).toBeDefined());
    focused = false;
    release!(JSON.stringify({ restSeconds: 90, weightUnit: "kg" }));
    await pending;
    expect(onLoaded).not.toHaveBeenCalled();
  });

  it("does not apply a stale permission choice after its data generation changes", async () => {
    let release: ((value: string) => void) | undefined;
    storage.getItem.mockImplementationOnce(
      () =>
        new Promise<string>((resolve) => {
          release = resolve;
        }),
    );
    let current = true;
    const pending = updateSettingsIfCurrent(
      { soundRestInBackground: true },
      () => current,
    );
    await vi.waitFor(() => expect(release).toBeDefined());
    current = false;
    release!(JSON.stringify({ restSeconds: 90, weightUnit: "kg" }));

    await expect(pending).resolves.toBe(false);
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it("allows subsequent settings writes after a failed screen read", async () => {
    storage.getItem.mockRejectedValueOnce(new Error("read failed"));
    await expect(refreshSettingsInOrder(vi.fn(), () => true)).rejects.toThrow(
      "read failed",
    );
    await updateSettings({ weightUnit: "lbs" });
    expect((await loadSettings()).weightUnit).toBe("lbs");
  });

  it("preserves rapid independent timer and sound choices in the same queue", async () => {
    await Promise.all([
      updateSettings({ restTimerEnabled: false }),
      updateSettings({ hapticsEnabled: false }),
      updateSettings({ soundsEnabled: false }),
      updateSettings({ soundTheme: "glass" }),
      updateSettings({ soundSetComplete: true }),
      updateSettings({ soundRestInBackground: true }),
    ]);
    expect(await loadSettings()).toMatchObject({
      restTimerEnabled: false,
      hapticsEnabled: false,
      soundsEnabled: false,
      soundTheme: "glass",
      soundSetComplete: true,
      soundRestInBackground: true,
    });
  });

  it("normalizes invalid stored feedback values without affecting core settings", async () => {
    storage.getItem.mockResolvedValueOnce(
      JSON.stringify({
        restSeconds: 120,
        weightUnit: "lbs",
        hapticsEnabled: "sometimes",
        restTimerEnabled: "no",
        soundsEnabled: 1,
        soundTheme: "neon",
        soundRestInBackground: "yes",
      }),
    );
    expect(await loadSettings()).toEqual({
      restSeconds: 120,
      weightUnit: "lbs",
      ...DEFAULT_FEEDBACK_SETTINGS,
    });
  });
});
