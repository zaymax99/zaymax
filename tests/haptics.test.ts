import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  platform: "ios",
  state: "active" as string | null,
  time: 1000,
  impact: vi.fn(),
  selection: vi.fn(),
  notification: vi.fn(),
  getItem: vi.fn(),
  listeners: [] as ((state: string) => void)[],
}));
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: { getItem: mocks.getItem },
}));
vi.mock("expo-haptics", () => ({
  impactAsync: mocks.impact,
  selectionAsync: mocks.selection,
  notificationAsync: mocks.notification,
  ImpactFeedbackStyle: { Soft: "soft", Light: "light", Medium: "medium" },
  NotificationFeedbackType: { Success: "success", Warning: "warning" },
}));
vi.mock("react-native", () => ({
  Platform: {
    get OS() {
      return mocks.platform;
    },
  },
  AppState: {
    get currentState() {
      return mocks.state;
    },
    addEventListener: (_event: string, listener: (state: string) => void) => {
      mocks.listeners.push(listener);
      return { remove: vi.fn() };
    },
  },
}));

let haptics: typeof import("../lib/haptics");
beforeEach(async () => {
  vi.resetModules();
  vi.resetAllMocks();
  vi.stubEnv("NODE_ENV", "production");
  mocks.platform = "ios";
  mocks.state = "active";
  mocks.time = 1000;
  mocks.listeners = [];
  mocks.getItem.mockResolvedValue(null);
  vi.spyOn(performance, "now").mockImplementation(() => mocks.time);
  mocks.impact.mockResolvedValue(undefined);
  mocks.selection.mockResolvedValue(undefined);
  mocks.notification.mockResolvedValue(undefined);
  haptics = await import("../lib/haptics");
  await haptics.refreshHapticsSetting();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("quiet foreground haptics", () => {
  it("stays silent while the first read is pending and honors a stored off switch", async () => {
    let resolve!: (value: string) => void;
    mocks.getItem.mockReset().mockReturnValueOnce(
      new Promise<string>((done) => {
        resolve = done;
      }),
    );
    mocks.impact.mockClear();
    mocks.listeners = [];
    vi.resetModules();
    const fresh = await import("../lib/haptics");

    fresh.hapticTap();
    expect(mocks.impact).not.toHaveBeenCalled();
    expect(fresh.areHapticsEnabled()).toBe(false);

    resolve(JSON.stringify({ hapticsEnabled: false }));
    for (let index = 0; index < 5; index += 1) await Promise.resolve();
    fresh.hapticTap();
    expect(mocks.impact).not.toHaveBeenCalled();
    expect(fresh.areHapticsEnabled()).toBe(false);
  });

  it("stays silent after an initial read failure until a later refresh succeeds", async () => {
    mocks.getItem.mockReset().mockRejectedValueOnce(new Error("storage busy"));
    mocks.impact.mockClear();
    mocks.listeners = [];
    vi.resetModules();
    const fresh = await import("../lib/haptics");
    for (let index = 0; index < 5; index += 1) await Promise.resolve();

    fresh.hapticTap();
    expect(mocks.impact).not.toHaveBeenCalled();
    expect(fresh.areHapticsEnabled()).toBe(false);

    mocks.getItem.mockResolvedValue(null);
    await fresh.refreshHapticsSetting();
    fresh.hapticTap();
    expect(fresh.areHapticsEnabled()).toBe(true);
    expect(mocks.impact).toHaveBeenCalledOnce();

    mocks.getItem.mockRejectedValueOnce(new Error("temporary failure"));
    await fresh.refreshHapticsSetting();
    expect(fresh.areHapticsEnabled()).toBe(true);
  });

  it("disables every custom haptic independently from sound settings", async () => {
    mocks.getItem.mockResolvedValue(
      JSON.stringify({ hapticsEnabled: false, soundsEnabled: true }),
    );
    await haptics.refreshHapticsSetting();
    expect(haptics.areHapticsEnabled()).toBe(false);

    haptics.hapticTap();
    haptics.hapticAction();
    haptics.hapticSelection();
    haptics.hapticSuccess();
    haptics.hapticWarning();
    expect(mocks.impact).not.toHaveBeenCalled();
    expect(mocks.selection).not.toHaveBeenCalled();
    expect(mocks.notification).not.toHaveBeenCalled();
  });

  it("keeps an explicit choice authoritative over an older storage refresh", async () => {
    let resolve!: (value: string) => void;
    mocks.getItem.mockImplementationOnce(
      () =>
        new Promise<string>((done) => {
          resolve = done;
        }),
    );
    const pending = haptics.refreshHapticsSetting();
    haptics.setHapticsEnabled(false);
    resolve(JSON.stringify({ hapticsEnabled: true }));
    await pending;
    expect(haptics.areHapticsEnabled()).toBe(false);
  });

  it("refreshes the persisted switch when the app returns to foreground", async () => {
    haptics.setHapticsEnabled(true);
    mocks.getItem.mockResolvedValue(JSON.stringify({ hapticsEnabled: false }));
    expect(mocks.listeners).toHaveLength(1);
    mocks.listeners[0]("active");
    for (let index = 0; index < 5; index += 1) await Promise.resolve();
    expect(haptics.areHapticsEnabled()).toBe(false);
  });

  it("uses soft contact, light actions and the semantic selection feedback", () => {
    haptics.hapticTap();
    mocks.time += 200;
    haptics.hapticAction();
    mocks.time += 200;
    haptics.hapticSelection();
    expect(mocks.impact.mock.calls).toEqual([["soft"], ["light"]]);
    expect(mocks.selection).toHaveBeenCalledOnce();
  });

  it("coalesces duplicate interaction signals without delaying or queuing them", () => {
    haptics.hapticTap();
    haptics.hapticSelection();
    haptics.hapticAction();
    mocks.time += 89;
    haptics.hapticSelection();
    expect(mocks.impact).toHaveBeenCalledTimes(1);
    expect(mocks.selection).not.toHaveBeenCalled();
    mocks.time += 1;
    haptics.hapticSelection();
    expect(mocks.selection).toHaveBeenCalledOnce();
  });

  it("allows an immediate success after an action while suppressing repeated notifications", () => {
    haptics.hapticAction();
    haptics.hapticSuccess();
    haptics.hapticSuccess();
    haptics.hapticWarning();
    expect(mocks.notification.mock.calls).toEqual([["success"]]);
    mocks.time += 650;
    haptics.hapticWarning();
    expect(mocks.notification.mock.calls).toEqual([["success"], ["warning"]]);
  });

  it("leaves a brief quiet interval after a semantic notification", () => {
    haptics.hapticSuccess();
    mocks.time += 219;
    haptics.hapticTap();
    expect(mocks.impact).not.toHaveBeenCalled();
    mocks.time += 1;
    haptics.hapticTap();
    expect(mocks.impact).toHaveBeenCalledOnce();
  });

  it.each(["background", "inactive", "unknown", null])(
    "does not vibrate or consume the next foreground response in %s",
    (state) => {
      mocks.state = state;
      haptics.hapticTap();
      haptics.hapticAction();
      haptics.hapticSelection();
      haptics.hapticSuccess();
      haptics.hapticWarning();
      expect(mocks.impact).not.toHaveBeenCalled();
      expect(mocks.selection).not.toHaveBeenCalled();
      expect(mocks.notification).not.toHaveBeenCalled();
      mocks.state = "active";
      haptics.hapticTap();
      expect(mocks.impact).toHaveBeenCalledOnce();
    },
  );

  it("remains silent on web and in unrelated test runs", () => {
    mocks.platform = "web";
    haptics.hapticTap();
    haptics.hapticSuccess();
    mocks.platform = "ios";
    vi.stubEnv("NODE_ENV", "test");
    haptics.hapticSelection();
    haptics.hapticWarning();
    expect(mocks.impact).not.toHaveBeenCalled();
    expect(mocks.selection).not.toHaveBeenCalled();
    expect(mocks.notification).not.toHaveBeenCalled();
  });

  it("absorbs both synchronous native failures and rejected native promises", async () => {
    mocks.impact.mockImplementationOnce(() => {
      throw new Error("Unavailable native module");
    });
    expect(() => haptics.hapticTap()).not.toThrow();
    mocks.time += 200;
    mocks.selection.mockRejectedValueOnce(new Error("Device unavailable"));
    expect(() => haptics.hapticSelection()).not.toThrow();
    await Promise.resolve();
    haptics.hapticSuccess();
    expect(mocks.notification).toHaveBeenCalledOnce();
  });
});
