import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FeedbackSettingsInput } from "../lib/feedback-settings";

const mocks = vi.hoisted(() => ({
  appState: {
    currentState: "active" as string | null,
    addEventListener: vi.fn(),
  },
  sound: vi.fn(),
  haptic: vi.fn(),
}));
vi.mock("react-native", () => ({ AppState: mocks.appState }));
vi.mock("../lib/app-sounds", () => ({ playAppSound: mocks.sound }));
vi.mock("../lib/haptics", () => ({ hapticWarning: mocks.haptic }));

let controller: typeof import("../lib/rest-timer-feedback");
let listeners: Set<(state: string) => void>;
const start = Date.parse("2026-09-23T10:00:00Z");
const input = (
  seconds = 60,
  settings: FeedbackSettingsInput = {},
  sessionId = "workout:session-one",
) => ({
  endsAt: new Date(start + seconds * 1000).toISOString(),
  sessionId,
  settings,
});
function appState(state: string) {
  mocks.appState.currentState = state;
  for (const listener of [...listeners]) listener(state);
}

beforeEach(async () => {
  vi.resetModules();
  vi.resetAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(start);
  mocks.appState.currentState = "active";
  mocks.sound.mockResolvedValue(undefined);
  listeners = new Set();
  mocks.appState.addEventListener.mockImplementation(
    (_event: string, listener: (state: string) => void) => {
      listeners.add(listener);
      return { remove: () => listeners.delete(listener) };
    },
  );
  controller = await import("../lib/rest-timer-feedback");
});
afterEach(() => {
  controller.syncForegroundRestFeedback();
  vi.useRealTimers();
});

describe("route-independent foreground rest feedback", () => {
  it("plays once at the deadline without an active screen, permission, or background opt-in", async () => {
    controller.syncForegroundRestFeedback(input());
    expect(vi.getTimerCount()).toBe(1);
    expect(listeners.size).toBe(1);
    await vi.advanceTimersByTimeAsync(59_999);
    expect(mocks.sound).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(mocks.sound).toHaveBeenCalledWith(
      "restComplete",
      expect.objectContaining({ soundRestInBackground: false }),
    );
    expect(mocks.haptic).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
    expect(listeners.size).toBe(0);
  });

  it.each(["timeout-first", "visual-tick-first"])(
    "deduplicates visual tick, timeout, cancel and repeated ended input: %s",
    async (order) => {
      const rest = input();
      controller.syncForegroundRestFeedback(rest);
      if (order === "timeout-first") {
        await vi.advanceTimersByTimeAsync(60_000);
      } else {
        vi.setSystemTime(start + 60_000);
      }
      controller.flushForegroundRestFeedback(rest.endsAt);
      controller.flushForegroundRestFeedback(rest.endsAt);
      controller.syncForegroundRestFeedback();
      controller.syncForegroundRestFeedback(rest);
      await vi.advanceTimersByTimeAsync(60_000);
      expect(mocks.sound).toHaveBeenCalledOnce();
      expect(mocks.haptic).toHaveBeenCalledOnce();
    },
  );

  it("updates settings/theme in place with only one listener and timeout", async () => {
    const settings: FeedbackSettingsInput = { soundTheme: "silk" };
    controller.syncForegroundRestFeedback(input(60, settings));
    settings.soundTheme = "glass";
    controller.syncForegroundRestFeedback(input(60, { soundTheme: "bloom" }));
    expect(vi.getTimerCount()).toBe(1);
    expect(listeners.size).toBe(1);
    expect(mocks.appState.addEventListener).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(mocks.sound).toHaveBeenCalledWith(
      "restComplete",
      expect.objectContaining({ soundTheme: "bloom" }),
    );
  });

  it("replaces an old deadline and ignores its stale visual flush", async () => {
    const old = input(30);
    const next = input(60);
    controller.syncForegroundRestFeedback(old);
    await vi.advanceTimersByTimeAsync(10_000);
    controller.syncForegroundRestFeedback(next);
    await vi.advanceTimersByTimeAsync(20_000);
    controller.flushForegroundRestFeedback(old.endsAt);
    expect(mocks.sound).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(1);
    expect(listeners.size).toBe(1);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(mocks.sound).toHaveBeenCalledOnce();
  });

  it("cancels reset/discard timers completely", async () => {
    controller.syncForegroundRestFeedback(input());
    controller.syncForegroundRestFeedback();
    expect(listeners.size).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(mocks.haptic).not.toHaveBeenCalled();
    expect(mocks.sound).not.toHaveBeenCalled();
  });

  it.each(["soundsEnabled", "soundRestComplete"] as const)(
    "preserves timer haptics when %s is disabled",
    async (setting) => {
      controller.syncForegroundRestFeedback(input(60, { [setting]: false }));
      await vi.advanceTimersByTimeAsync(60_000);
      expect(mocks.sound).not.toHaveBeenCalled();
      expect(mocks.haptic).toHaveBeenCalledOnce();
    },
  );

  it("disabling the rest timer cancels both sound and haptics", async () => {
    controller.syncForegroundRestFeedback(input());
    controller.syncForegroundRestFeedback(
      input(60, { restTimerEnabled: false }),
    );
    await vi.advanceTimersByTimeAsync(60_000);
    expect(mocks.sound).not.toHaveBeenCalled();
    expect(mocks.haptic).not.toHaveBeenCalled();
    expect(listeners.size).toBe(0);
  });

  it("does not play or catch up a timer that ended in the background", async () => {
    controller.syncForegroundRestFeedback(input());
    appState("background");
    await vi.advanceTimersByTimeAsync(60_000);
    appState("active");
    controller.flushForegroundRestFeedback();
    expect(mocks.sound).not.toHaveBeenCalled();
    expect(mocks.haptic).not.toHaveBeenCalled();
  });

  it("does not duplicate the OS notification when resuming 500ms after a suspended deadline", async () => {
    const rest = input();
    controller.syncForegroundRestFeedback(rest);
    appState("inactive");
    appState("background");
    // Change wall time without executing the suspended JS timeout.
    vi.setSystemTime(start + 60_500);
    appState("active");
    controller.flushForegroundRestFeedback(rest.endsAt);
    controller.syncForegroundRestFeedback(rest);
    await vi.advanceTimersByTimeAsync(1000);
    expect(mocks.sound).not.toHaveBeenCalled();
    expect(mocks.haptic).not.toHaveBeenCalled();
    expect(listeners.size).toBe(0);
  });

  it("rejects a resume exactly at the deadline but allows returning before it", async () => {
    controller.syncForegroundRestFeedback(input(30));
    appState("background");
    vi.setSystemTime(start + 30_000);
    appState("active");
    expect(mocks.sound).not.toHaveBeenCalled();
    controller.syncForegroundRestFeedback(input(60));
    appState("background");
    await vi.advanceTimersByTimeAsync(10_000);
    appState("active");
    await vi.advanceTimersByTimeAsync(20_000);
    expect(mocks.sound).toHaveBeenCalledOnce();
  });

  it("does not reset foreground continuity when an identical active state is emitted", () => {
    controller.syncForegroundRestFeedback(input());
    vi.setSystemTime(start + 60_050);
    appState("active");
    expect(mocks.sound).toHaveBeenCalledOnce();
  });

  it("rejects late foreground execution and already-expired or invalid inputs", () => {
    controller.syncForegroundRestFeedback(input());
    vi.setSystemTime(start + 62_000);
    controller.flushForegroundRestFeedback();
    controller.syncForegroundRestFeedback(input());
    controller.syncForegroundRestFeedback({ ...input(), endsAt: "bad date" });
    expect(mocks.sound).not.toHaveBeenCalled();
    expect(mocks.haptic).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
    expect(listeners.size).toBe(0);
  });

  it("snapshots settings instead of observing unrelated caller mutations", async () => {
    const settings: FeedbackSettingsInput = { soundTheme: "silk" };
    controller.syncForegroundRestFeedback(input(60, settings));
    settings.soundTheme = "glass";
    settings.soundsEnabled = false;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(mocks.sound).toHaveBeenCalledWith(
      "restComplete",
      expect.objectContaining({ soundTheme: "silk", soundsEnabled: true }),
    );
  });

  it("contains haptic, audio and subscription failures", async () => {
    mocks.haptic.mockImplementation(() => {
      throw new Error("no haptic module");
    });
    mocks.sound.mockRejectedValue(new Error("no audio module"));
    controller.syncForegroundRestFeedback(input());
    await vi.advanceTimersByTimeAsync(60_000);
    expect(mocks.sound).toHaveBeenCalledOnce();
    mocks.appState.addEventListener.mockImplementationOnce(() => {
      throw new Error("no subscription");
    });
    expect(() =>
      controller.syncForegroundRestFeedback(input(120)),
    ).not.toThrow();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("continues correctly if the wall clock moves backwards before timeout delivery", async () => {
    controller.syncForegroundRestFeedback(input(60));
    vi.setSystemTime(start - 30_000);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(mocks.sound).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(1);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(mocks.sound).toHaveBeenCalledOnce();
  });
});
