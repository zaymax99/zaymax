import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cancelRestTimerNotification,
  requestRestTimerNotificationPermission,
  REST_NOTIFICATION_ID,
  syncRestTimerNotification,
  updateRestTimerFeedbackSettings,
} from "../lib/rest-timer-notifications";
import type { AppSettings } from "../lib/workouts";

const mocks = vi.hoisted(() => ({
  platform: { OS: "ios" },
  permission: vi.fn(),
  request: vi.fn(),
  cancel: vi.fn(),
  schedule: vi.fn(),
  channel: vi.fn(),
  handler: vi.fn(),
  foreground: vi.fn(),
  stopSounds: vi.fn(),
}));
vi.mock("react-native", () => ({ Platform: mocks.platform }));
vi.mock("../lib/lock-screen-reminders", () => ({
  configureLockScreenReminderHandler: mocks.handler,
}));
vi.mock("../lib/rest-timer-feedback", () => ({
  syncForegroundRestFeedback: mocks.foreground,
}));
vi.mock("../lib/app-sounds", () => ({ stopAppSounds: mocks.stopSounds }));
vi.mock("expo-notifications", () => ({
  getPermissionsAsync: mocks.permission,
  requestPermissionsAsync: mocks.request,
  cancelScheduledNotificationAsync: mocks.cancel,
  scheduleNotificationAsync: mocks.schedule,
  setNotificationChannelAsync: mocks.channel,
  AndroidImportance: { DEFAULT: 3 },
  SchedulableTriggerInputTypes: { DATE: "date" },
}));
const allowed = {
  granted: true,
  canAskAgain: true,
  ios: { status: 2, allowsSound: true },
};
const now = new Date("2026-09-23T10:00:00Z");
const settings: AppSettings = {
  restSeconds: 60,
  weightUnit: "kg",
  soundRestInBackground: true,
};
const input = (patch: Partial<AppSettings> = {}) => ({
  endsAt: new Date(now.getTime() + 60_000).toISOString(),
  sessionId: "session-1",
  settings: { ...settings, ...patch },
  language: "de" as const,
});
beforeEach(async () => {
  await cancelRestTimerNotification();
  vi.resetAllMocks();
  mocks.platform.OS = "ios";
  vi.useFakeTimers();
  vi.setSystemTime(now);
  mocks.permission.mockResolvedValue(allowed);
  mocks.cancel.mockResolvedValue(undefined);
  mocks.schedule.mockResolvedValue(REST_NOTIFICATION_ID);
});
afterEach(() => {
  vi.useRealTimers();
});

describe("optional system rest reminder", () => {
  it("applies master mute immediately while native notification cancellation is pending", async () => {
    let release!: () => void;
    mocks.cancel.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    );
    const pending = updateRestTimerFeedbackSettings({ soundsEnabled: false });
    try {
      expect(mocks.stopSounds).toHaveBeenCalledOnce();
    } finally {
      await vi.waitFor(() => expect(release).toBeTypeOf("function"));
      release();
      await pending;
    }
  });

  it("updates the sound theme without losing the running foreground deadline", async () => {
    await syncRestTimerNotification(input());
    await updateRestTimerFeedbackSettings({ soundTheme: "glass" });
    expect(mocks.foreground.mock.lastCall?.[0]).toMatchObject({
      endsAt: input().endsAt,
      settings: { soundTheme: "glass" },
    });
    expect(mocks.schedule.mock.lastCall?.[0].content.sound).toBe(
      "glass-rest-complete.wav",
    );
  });
  it("keeps the foreground haptic deadline when sounds are muted, but clears it when the timer is disabled", async () => {
    await syncRestTimerNotification(input());
    mocks.schedule.mockClear();
    await updateRestTimerFeedbackSettings({ soundsEnabled: false });
    expect(mocks.foreground.mock.lastCall?.[0]).toMatchObject({
      endsAt: input().endsAt,
      settings: { soundsEnabled: false, soundRestInBackground: true },
    });
    expect(mocks.schedule).not.toHaveBeenCalled();
    await updateRestTimerFeedbackSettings({ restTimerEnabled: false });
    expect(mocks.foreground.mock.lastCall?.[0].settings.restTimerEnabled).toBe(
      false,
    );
    // Re-enabling never restarts a pause that the user deliberately stopped.
    await updateRestTimerFeedbackSettings({ restTimerEnabled: true });
    expect(mocks.foreground.mock.lastCall).toEqual([undefined]);
  });
  it("cannot revive an aborted or already expired pause through sound settings", async () => {
    await syncRestTimerNotification(input());
    await cancelRestTimerNotification();
    await updateRestTimerFeedbackSettings({ soundTheme: "glass" });
    expect(mocks.foreground.mock.lastCall).toEqual([undefined]);
    await syncRestTimerNotification(input());
    vi.setSystemTime(now.getTime() + 61_000);
    mocks.schedule.mockClear();
    await updateRestTimerFeedbackSettings({ soundTheme: "bloom" });
    expect(mocks.schedule).not.toHaveBeenCalled();
  });
  it("keeps the in-app deadline independent of OS permission/background opt-in", async () => {
    mocks.platform.OS = "web";
    const timer = input({ soundRestInBackground: false });
    await syncRestTimerNotification(timer);
    expect(mocks.foreground).toHaveBeenCalledWith(timer);
    expect(mocks.schedule).not.toHaveBeenCalled();
    await cancelRestTimerNotification();
    expect(mocks.foreground.mock.lastCall).toEqual([undefined]);
  });
  it("replaces one dated notification using the selected bundled sound", async () => {
    await syncRestTimerNotification(input({ soundTheme: "bloom" }));
    expect(mocks.cancel).toHaveBeenCalledWith(REST_NOTIFICATION_ID);
    expect(mocks.schedule).toHaveBeenCalledWith(
      expect.objectContaining({
        identifier: REST_NOTIFICATION_ID,
        content: expect.objectContaining({
          sound: "bloom-rest-complete.wav",
          data: expect.objectContaining({ type: "rest-timer" }),
        }),
        trigger: { type: "date", date: new Date(now.getTime() + 60_000) },
      }),
    );
    expect(mocks.request).not.toHaveBeenCalled();
  });
  it.each([
    "restTimerEnabled",
    "soundsEnabled",
    "soundRestComplete",
    "soundRestInBackground",
  ] as const)("cancels instead of scheduling when %s is off", async (key) => {
    await syncRestTimerNotification(input({ [key]: false }));
    expect(mocks.cancel).toHaveBeenCalledWith(REST_NOTIFICATION_ID);
    expect(mocks.schedule).not.toHaveBeenCalled();
  });
  it("never requests permission automatically during a workout", async () => {
    mocks.permission.mockResolvedValue({ granted: false, canAskAgain: true });
    await syncRestTimerNotification(input());
    expect(mocks.request).not.toHaveBeenCalled();
    expect(mocks.schedule).not.toHaveBeenCalled();
  });
  it("requests sound permission only through the explicit opt-in", async () => {
    mocks.permission.mockResolvedValue({ granted: false, canAskAgain: true });
    mocks.request.mockResolvedValue(allowed);
    expect(await requestRestTimerNotificationPermission()).toBe(true);
    expect(mocks.request).toHaveBeenCalledWith({
      ios: { allowAlert: true, allowSound: true, allowBadge: false },
    });
  });
  it("does not accept notifications with sound disabled in iOS", async () => {
    mocks.permission.mockResolvedValue({
      ...allowed,
      canAskAgain: false,
      ios: { status: 2, allowsSound: false },
    });
    expect(await requestRestTimerNotificationPermission()).toBe(false);
    await syncRestTimerNotification(input());
    expect(mocks.schedule).not.toHaveBeenCalled();
  });
  it("upgrades provisional iOS authorization only after explicit opt-in", async () => {
    mocks.permission.mockResolvedValue({
      ...allowed,
      ios: { status: 3, allowsSound: true },
    });
    await syncRestTimerNotification(input());
    expect(mocks.schedule).not.toHaveBeenCalled();
    expect(mocks.request).not.toHaveBeenCalled();
    mocks.request.mockResolvedValue(allowed);
    expect(await requestRestTimerNotificationPermission()).toBe(true);
    expect(mocks.request).toHaveBeenCalledOnce();
  });
  it("does not post an expired notification on return to the app", async () => {
    await syncRestTimerNotification({ ...input(), endsAt: now.toISOString() });
    expect(mocks.schedule).not.toHaveBeenCalled();
  });
  it("lets cancellation supersede a scheduling call waiting for permission", async () => {
    let release!: (value: typeof allowed) => void;
    let entered!: () => void;
    const reached = new Promise<void>((resolve) => {
      entered = resolve;
    });
    mocks.permission.mockImplementationOnce(() => {
      entered();
      return new Promise((resolve) => {
        release = resolve;
      });
    });
    const pending = syncRestTimerNotification(input());
    await reached;
    const cancel = cancelRestTimerNotification();
    release(allowed);
    await pending;
    await cancel;
    expect(mocks.schedule).not.toHaveBeenCalled();
  });
  it("cancels a scheduling call that completed after a reset request", async () => {
    let release!: () => void;
    let entered!: () => void;
    const reached = new Promise<void>((resolve) => {
      entered = resolve;
    });
    mocks.schedule.mockImplementationOnce(() => {
      entered();
      return new Promise<void>((resolve) => {
        release = resolve;
      });
    });
    const pending = syncRestTimerNotification(input());
    await reached;
    const cancel = cancelRestTimerNotification();
    release();
    await pending;
    await cancel;
    expect(mocks.cancel.mock.invocationCallOrder.at(-1)).toBeGreaterThan(
      mocks.schedule.mock.invocationCallOrder[0],
    );
  });
  it("creates a theme-specific Android channel", async () => {
    mocks.platform.OS = "android";
    await syncRestTimerNotification(input({ soundTheme: "glass" }));
    expect(mocks.channel).toHaveBeenCalledWith(
      "zaymax-rest-glass-v1",
      expect.objectContaining({
        sound: "glass-rest-complete.wav",
        enableVibrate: false,
      }),
    );
    expect(mocks.schedule.mock.lastCall?.[0].trigger.channelId).toBe(
      "zaymax-rest-glass-v1",
    );
  });
  it("does nothing on web", async () => {
    mocks.platform.OS = "web";
    expect(await requestRestTimerNotificationPermission()).toBe(false);
    await syncRestTimerNotification(input());
    expect(mocks.schedule).not.toHaveBeenCalled();
    expect(mocks.permission).not.toHaveBeenCalled();
  });
  it("contains OS errors and recovers for the next timer", async () => {
    mocks.schedule.mockRejectedValueOnce(new Error("OS busy"));
    await expect(syncRestTimerNotification(input())).resolves.toBeUndefined();
    await syncRestTimerNotification(input());
    expect(mocks.schedule).toHaveBeenCalledTimes(2);
  });
});
