import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

import plist from "@expo/plist";
import { beforeEach, describe, expect, it, vi } from "vitest";

import config from "../app.config";
import {
  endWorkoutActivity,
  resetWorkoutActivityCacheForTests,
  startWorkoutActivity,
  toNativeWorkoutActivityState,
  updateWorkoutActivity,
  workoutActivitySessionId,
} from "../lib/workout-live-activity";

const native = vi.hoisted(() => ({
  getBridge: vi.fn(),
  platform: { OS: "ios" as string },
}));

vi.mock("react-native", () => ({ Platform: native.platform }));
vi.mock("@/native-packages/zaymax-widget-bridge", () => ({
  getZaymaxWidgetBridge: native.getBridge,
}));

const require = createRequire(import.meta.url);
const root = process.cwd();
const widgetDir = path.join(root, "targets", "ZaymaxNoteWidget");
const bridgeDir = path.join(
  root,
  "native-packages",
  "zaymax-widget-bridge",
  "ios",
);
const read = (...parts: string[]) =>
  readFileSync(path.join(...parts), "utf8").replace(/\r\n/g, "\n");

const session = {
  workoutId: "push-day",
  startedAt: "2026-11-21T10:00:00.000Z",
  workoutName: "Push Day",
  labels: { set: "Satz", rest: "Pause" },
};
const state = {
  exerciseName: "Bankdrücken",
  setNumber: 2,
  setCount: 4,
  exerciseNumber: 1,
  exerciseCount: 5,
  restEndsAt: "2026-11-21T10:05:00.000Z",
  restSeconds: 90,
};

function makeBridge() {
  return {
    setString: vi.fn(),
    getString: vi.fn(),
    reloadWidget: vi.fn(),
    areWorkoutActivitiesEnabled: vi.fn(() => true),
    startWorkoutActivity: vi.fn(async (_payloadJson: string) => "started"),
    updateWorkoutActivity: vi.fn(
      async (_sessionId: string, _stateJson: string) => "updated",
    ),
    endWorkoutActivity: vi.fn(async (_sessionId: string | null) => 1),
  };
}

describe("workout Live Activity JS API", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    native.platform.OS = "ios";
    resetWorkoutActivityCacheForTests();
  });

  it.each(["android", "web"])("no-ops on %s", async (os) => {
    native.platform.OS = os;
    await expect(startWorkoutActivity(session, state)).resolves.toBe(
      "unsupported",
    );
    await expect(updateWorkoutActivity(session, state)).resolves.toBe(
      "unsupported",
    );
    await expect(endWorkoutActivity(session)).resolves.toBe("unsupported");
    expect(native.getBridge).not.toHaveBeenCalled();
  });

  it("reports old binaries without the activity functions", async () => {
    native.getBridge.mockReturnValue({
      setString: vi.fn(),
      getString: vi.fn(),
      reloadWidget: vi.fn(),
    });
    await expect(startWorkoutActivity(session, state)).resolves.toBe(
      "requires-native-build",
    );
    native.getBridge.mockReturnValue(null);
    await expect(endWorkoutActivity()).resolves.toBe("requires-native-build");
    native.getBridge.mockImplementation(() => {
      throw new Error("no module");
    });
    await expect(updateWorkoutActivity(session, state)).resolves.toBe(
      "requires-native-build",
    );
  });

  it("starts with a JSON payload keyed by the session", async () => {
    const bridge = makeBridge();
    native.getBridge.mockReturnValue(bridge);
    await expect(startWorkoutActivity(session, state)).resolves.toBe(
      "started",
    );
    const payload = JSON.parse(bridge.startWorkoutActivity.mock.calls[0][0]);
    const endMs = Date.parse(state.restEndsAt);
    expect(payload).toEqual({
      sessionId: "push-day:2026-11-21T10:00:00.000Z",
      workoutId: "push-day",
      workoutName: "Push Day",
      startedAtMs: Date.parse(session.startedAt),
      labels: { set: "Satz", rest: "Pause", restDone: "", paused: "" },
      state: {
        exerciseName: "Bankdrücken",
        setNumber: 2,
        setCount: 4,
        exerciseNumber: 1,
        exerciseCount: 5,
        restStartedAtMs: endMs - 90_000,
        restEndsAtMs: endMs,
        restPausedSeconds: null,
      },
    });
    expect(workoutActivitySessionId(session)).toBe(payload.sessionId);
  });

  it("mirrors the live workout to the Watch app", async () => {
    const bridge = {
      ...makeBridge(),
      updateWatchWorkout: vi.fn(),
      endWatchWorkout: vi.fn(),
    };
    native.getBridge.mockReturnValue(bridge);
    await startWorkoutActivity(session, state);
    expect(bridge.updateWatchWorkout).toHaveBeenCalledOnce();
    expect(JSON.parse(bridge.updateWatchWorkout.mock.calls[0][0])).toEqual(
      expect.objectContaining({
        active: true,
        workoutName: "Push Day",
        exerciseName: "Bankdrücken",
        setNumber: 2,
        setCount: 4,
      }),
    );
    await updateWorkoutActivity(session, { ...state, setNumber: 3 });
    expect(JSON.parse(bridge.updateWatchWorkout.mock.calls[1][0]).setNumber).toBe(
      3,
    );
    await endWorkoutActivity(session);
    expect(bridge.endWatchWorkout).toHaveBeenCalledOnce();
  });

  it("skips identical updates and resends after a change", async () => {
    const bridge = makeBridge();
    native.getBridge.mockReturnValue(bridge);
    await startWorkoutActivity(session, state);
    await expect(updateWorkoutActivity(session, state)).resolves.toBe(
      "unchanged",
    );
    await expect(
      updateWorkoutActivity(session, { ...state, setNumber: 3 }),
    ).resolves.toBe("updated");
    expect(bridge.updateWorkoutActivity).toHaveBeenCalledTimes(1);
    expect(bridge.updateWorkoutActivity.mock.calls[0][0]).toBe(
      "push-day:2026-11-21T10:00:00.000Z",
    );
    expect(
      JSON.parse(bridge.updateWorkoutActivity.mock.calls[0][1]).setNumber,
    ).toBe(3);
  });

  it("runs calls in order so an update never overtakes its start", async () => {
    const bridge = makeBridge();
    const order: string[] = [];
    bridge.startWorkoutActivity.mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      order.push("start");
      return "started";
    });
    bridge.updateWorkoutActivity.mockImplementation(async () => {
      order.push("update");
      return "updated";
    });
    bridge.endWorkoutActivity.mockImplementation(async () => {
      order.push("end");
      return 1;
    });
    native.getBridge.mockReturnValue(bridge);
    const results = await Promise.all([
      startWorkoutActivity(session, state),
      updateWorkoutActivity(session, { ...state, setNumber: 3 }),
      endWorkoutActivity(session),
    ]);
    expect(order).toEqual(["start", "update", "end"]);
    expect(results).toEqual(["started", "updated", "ended"]);
  });

  it("maps disabled, missing and native failures without throwing", async () => {
    const bridge = makeBridge();
    native.getBridge.mockReturnValue(bridge);
    bridge.startWorkoutActivity.mockResolvedValueOnce("disabled");
    await expect(startWorkoutActivity(session, state)).resolves.toBe(
      "disabled",
    );
    bridge.updateWorkoutActivity.mockResolvedValueOnce("missing");
    await expect(updateWorkoutActivity(session, state)).resolves.toBe(
      "missing",
    );
    bridge.startWorkoutActivity.mockRejectedValueOnce(new Error("boom"));
    await expect(startWorkoutActivity(session, state)).resolves.toBe("failed");
    bridge.endWorkoutActivity.mockResolvedValueOnce(0);
    await expect(endWorkoutActivity()).resolves.toBe("missing");
    expect(bridge.endWorkoutActivity).toHaveBeenLastCalledWith(null);
  });

  it("normalizes state for the native payload", () => {
    expect(
      toNativeWorkoutActivityState({
        exerciseName: "   ",
        setNumber: 9,
        setCount: 3,
        exerciseNumber: Number.NaN,
        restEndsAt: "not a date",
        restPausedSeconds: 41.6,
      }),
    ).toEqual({
      exerciseName: "—",
      setNumber: 3,
      setCount: 3,
      exerciseNumber: 1,
      exerciseCount: 1,
      restStartedAtMs: null,
      restEndsAtMs: null,
      restPausedSeconds: 42,
    });
    // A paused value is ignored while a countdown runs.
    expect(
      toNativeWorkoutActivityState({
        exerciseName: "Squat",
        setNumber: 1,
        setCount: 1,
        restEndsAt: 1_000_000,
        restPausedSeconds: 30,
      }).restPausedSeconds,
    ).toBeNull();
  });
});

describe("workout Live Activity native wiring", () => {
  it("enables Live Activities in the app Info.plist", () => {
    expect(config.ios?.infoPlist?.NSSupportsLiveActivities).toBe(true);
  });

  it("shares one identical ActivityAttributes definition between app and widget", () => {
    const widgetCopy = read(widgetDir, "ZaymaxWorkoutActivityAttributes.swift");
    const bridgeCopy = read(bridgeDir, "ZaymaxWorkoutActivityAttributes.swift");
    expect(bridgeCopy).toBe(widgetCopy);
    expect(widgetCopy).toContain(
      "struct ZaymaxWorkoutActivityAttributes: ActivityAttributes",
    );
  });

  it("registers the Live Activity in the widget bundle with ActivityKit linked", () => {
    const bundle = read(widgetDir, "ZaymaxNoteWidget.swift");
    expect(bundle).toContain("ZaymaxWorkoutLiveActivity()");
    const activity = read(widgetDir, "ZaymaxWorkoutLiveActivity.swift");
    expect(activity).toContain(
      "ActivityConfiguration(for: ZaymaxWorkoutActivityAttributes.self)",
    );
    expect(activity).toContain("Text(timerInterval:");
    const targetConfig = require(path.join(widgetDir, "expo-target.config.js"));
    const resolved = targetConfig(config);
    expect(resolved.frameworks).toContain("ActivityKit");
    expect(Number(resolved.deploymentTarget)).toBeGreaterThanOrEqual(16.1);
  });

  it("weak-links ActivityKit so the iOS 15.1 app still launches", () => {
    expect(read(bridgeDir, "ZaymaxWidgetBridge.podspec")).toContain(
      "s.weak_frameworks = 'ActivityKit', 'WatchConnectivity'",
    );
    const bridgeSource = read(bridgeDir, "ZaymaxWidgetBridgeModule.swift");
    for (const fn of [
      "startWorkoutActivity",
      "updateWorkoutActivity",
      "endWorkoutActivity",
      "areWorkoutActivitiesEnabled",
      "updateWatchWorkout",
      "endWatchWorkout",
    ])
      expect(bridgeSource).toContain(`"${fn}"`);
  });

  it("keeps Always On, Dynamic Island and Watch surfaces readable", () => {
    const activity = read(widgetDir, "ZaymaxWorkoutLiveActivity.swift");
    expect(activity).toContain("isLuminanceReduced");
    expect(activity).toContain("supplementalActivityFamilies([.small])");
    expect(activity).toContain("DynamicIslandExpandedRegion(.bottom)");
    expect(activity).toContain("activityBackgroundTint(activityInk)");
    const watchDir = path.join(root, "targets", "ZaymaxWatch");
    const watchConfig = require(path.join(watchDir, "expo-target.config.js"));
    expect(watchConfig(config).type).toBe("watch");
    expect(read(watchDir, "ZaymaxWatchApp.swift")).toContain(
      "WCSessionDelegate",
    );
    expect(read(watchDir, "ZaymaxWatchApp.swift")).toContain(
      "isLuminanceReduced",
    );
  });

  it.each(["de", "en", "pl"])(
    "localizes every Live Activity label in %s",
    (language) => {
      const source = read(widgetDir, "ZaymaxWorkoutLiveActivity.swift");
      const strings = read(widgetDir, `${language}.lproj`, "Localizable.strings");
      const keys = [...source.matchAll(/"(activity\.[a-z.]+)"/g)].map(
        (match) => match[1],
      );
      expect(keys.length).toBeGreaterThanOrEqual(4);
      for (const key of keys)
        expect(strings, `${language}: ${key}`).toMatch(
          new RegExp(`^"${key.replace(/\./g, "\\.")}" = "[^"]+";$`, "m"),
        );
    },
  );

  it("keeps the widget extension point unchanged", () => {
    const info = plist.parse(read(widgetDir, "Info.plist")) as Record<
      string,
      unknown
    >;
    expect(info.NSExtension).toEqual({
      NSExtensionPointIdentifier: "com.apple.widgetkit-extension",
    });
  });
});
