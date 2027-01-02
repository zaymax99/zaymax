import { Platform } from "react-native";

import {
  getZaymaxWidgetBridge,
  type ZaymaxWidgetBridgeModule,
} from "@/native-packages/zaymax-widget-bridge";

/**
 * iOS Live Activity for the running workout (Lock Screen, Always On Display,
 * Dynamic Island, and the Apple Watch Smart Stack). The same state is mirrored
 * to the Zaymax Watch app over WatchConnectivity.
 *
 * Everything here is best effort: on web/Android, on iOS < 16.2, on binaries
 * built before the native functions existed, or when the user turned Live
 * Activities off, the calls resolve with a status and never throw.
 */

export type WorkoutActivityStatus =
  | "started"
  | "updated"
  | "unchanged"
  | "ended"
  | "missing"
  | "disabled"
  | "unsupported"
  | "requires-native-build"
  | "failed";

export type WorkoutActivityIdentity = {
  workoutId: string;
  /** ActiveSession.startedAt (ISO string). Together with workoutId it identifies the session. */
  startedAt: string;
};

export type WorkoutActivityLabels = {
  /** e.g. "Satz" — rendered as "Satz 2/4". */
  set?: string;
  /** e.g. "Pause". */
  rest?: string;
  /** Shown once the rest countdown has reached zero. */
  restDone?: string;
  /** Appended to the rest label while the rest timer is paused. */
  paused?: string;
};

export type WorkoutActivitySession = WorkoutActivityIdentity & {
  workoutName: string;
  /** App-language labels; omitted labels use the widget's device-language strings. */
  labels?: WorkoutActivityLabels;
};

export type WorkoutActivityState = {
  exerciseKind?: "strength" | "cardio";
  exerciseName: string;
  /** 1-based set number of the focused set. */
  setNumber: number;
  setCount: number;
  /** 1-based exercise position. */
  exerciseNumber?: number;
  exerciseCount?: number;
  /** Deadline of the running rest timer (ActiveSession.restEndsAt). */
  restEndsAt?: string | number | Date | null;
  /** Full rest duration in seconds, used for the progress bar. */
  restSeconds?: number;
  /** Seconds left while the rest timer is paused (no restEndsAt). */
  restPausedSeconds?: number;
};

type NativeStatePayload = {
  exerciseKind?: "cardio";
  exerciseName: string;
  setNumber: number;
  setCount: number;
  exerciseNumber: number;
  exerciseCount: number;
  restStartedAtMs: number | null;
  restEndsAtMs: number | null;
  restPausedSeconds: number | null;
};

const MAX_TEXT_LENGTH = 80;

export function workoutActivitySessionId(session: WorkoutActivityIdentity) {
  // Same key the rest-timer notification uses for this session.
  return `${session.workoutId}:${session.startedAt}`;
}

function cleanText(value: unknown, fallback = "") {
  const text = typeof value === "string" ? value.trim() : "";
  return (text || fallback).slice(0, MAX_TEXT_LENGTH);
}

function positiveInt(value: unknown, fallback: number) {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.max(1, Math.round(value));
}

function toEpochMs(value: WorkoutActivityState["restEndsAt"]) {
  if (value === null || value === undefined || value === "") return null;
  const ms =
    value instanceof Date
      ? value.getTime()
      : typeof value === "number"
        ? value
        : Date.parse(value);
  return Number.isFinite(ms) && ms > 0 ? Math.round(ms) : null;
}

export function toNativeWorkoutActivityState(
  state: WorkoutActivityState,
): NativeStatePayload {
  const setCount = positiveInt(state.setCount, 1);
  const exerciseCount = positiveInt(state.exerciseCount, 1);
  const restEndsAtMs = toEpochMs(state.restEndsAt);
  const restSeconds =
    typeof state.restSeconds === "number" && Number.isFinite(state.restSeconds)
      ? Math.max(0, Math.round(state.restSeconds))
      : 0;
  const paused =
    restEndsAtMs === null &&
    typeof state.restPausedSeconds === "number" &&
    Number.isFinite(state.restPausedSeconds)
      ? Math.max(0, Math.round(state.restPausedSeconds))
      : 0;

  return {
    exerciseName: cleanText(state.exerciseName, "—"),
    ...(state.exerciseKind === "cardio"
      ? { exerciseKind: "cardio" as const }
      : {}),
    setNumber: Math.min(positiveInt(state.setNumber, 1), setCount),
    setCount,
    exerciseNumber: Math.min(
      positiveInt(state.exerciseNumber, 1),
      exerciseCount,
    ),
    exerciseCount,
    restStartedAtMs:
      restEndsAtMs !== null && restSeconds > 0
        ? restEndsAtMs - restSeconds * 1000
        : null,
    restEndsAtMs,
    restPausedSeconds: paused > 0 ? paused : null,
  };
}

// Native calls run strictly in order so an update can never overtake the
// start it depends on, and an end always wins over earlier updates.
let queue: Promise<unknown> = Promise.resolve();
const lastStateBySession = new Map<string, string>();
let lastWatchSession: WorkoutActivitySession | null = null;

function watchPayload(
  session: WorkoutActivitySession,
  state: WorkoutActivityState,
) {
  const nativeState = toNativeWorkoutActivityState(state);
  const labels = session.labels ?? {};
  return {
    active: true,
    workoutName: cleanText(session.workoutName),
    startedAtMs: toEpochMs(session.startedAt),
    setLabel: cleanText(labels.set),
    restLabel: cleanText(labels.rest),
    restDoneLabel: cleanText(labels.restDone),
    exerciseName: nativeState.exerciseName,
    setNumber: nativeState.setNumber,
    setCount: nativeState.setCount,
    exerciseNumber: nativeState.exerciseNumber,
    exerciseCount: nativeState.exerciseCount,
    restEndsAtMs: nativeState.restEndsAtMs,
    restPausedSeconds: nativeState.restPausedSeconds,
  };
}

function syncWatchWorkout(
  session: WorkoutActivitySession | null,
  state?: WorkoutActivityState,
) {
  if (Platform.OS !== "ios") return;
  try {
    const bridge = getZaymaxWidgetBridge();
    if (!session || !state) {
      lastWatchSession = null;
      bridge?.endWatchWorkout?.();
      return;
    }
    lastWatchSession = session;
    bridge?.updateWatchWorkout?.(JSON.stringify(watchPayload(session, state)));
  } catch {
    // Watch mirroring is optional and must never interrupt the workout.
  }
}

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task, task);
  queue = run.catch(() => undefined);
  return run;
}

type ActivityBridge = Required<
  Pick<
    ZaymaxWidgetBridgeModule,
    | "startWorkoutActivity"
    | "updateWorkoutActivity"
    | "endWorkoutActivity"
  >
> &
  Pick<ZaymaxWidgetBridgeModule, "areWorkoutActivitiesEnabled">;

function getActivityBridge(): ActivityBridge | "unsupported" | "requires-native-build" {
  if (Platform.OS !== "ios") return "unsupported" as const;
  try {
    const bridge = getZaymaxWidgetBridge();
    if (
      !bridge ||
      typeof bridge.startWorkoutActivity !== "function" ||
      typeof bridge.updateWorkoutActivity !== "function" ||
      typeof bridge.endWorkoutActivity !== "function"
    )
      return "requires-native-build" as const;
    return bridge as ActivityBridge;
  } catch {
    return "requires-native-build" as const;
  }
}

/** Whether the device can currently show the workout Live Activity. */
export function areWorkoutActivitiesEnabled(): boolean {
  const bridge = getActivityBridge();
  if (typeof bridge === "string") return false;
  try {
    return bridge.areWorkoutActivitiesEnabled?.() === true;
  } catch {
    return false;
  }
}

/**
 * Start the Live Activity for a session, or adopt the one still running for
 * the same session (e.g. after the app was killed and the session restored).
 * Activities left over from other sessions are ended.
 */
export function startWorkoutActivity(
  session: WorkoutActivitySession,
  state: WorkoutActivityState,
): Promise<WorkoutActivityStatus> {
  return enqueue(async () => {
    syncWatchWorkout(session, state);
    const bridge = getActivityBridge();
    if (typeof bridge === "string") return bridge;
    const sessionId = workoutActivitySessionId(session);
    const nativeState = toNativeWorkoutActivityState(state);
    const startedAtMs = toEpochMs(session.startedAt) ?? Date.now();
    const labels = session.labels ?? {};
    try {
      const status = await bridge.startWorkoutActivity(
        JSON.stringify({
          sessionId,
          workoutId: session.workoutId,
          workoutName: cleanText(session.workoutName),
          startedAtMs,
          labels: {
            set: cleanText(labels.set),
            rest: cleanText(labels.rest),
            restDone: cleanText(labels.restDone),
            paused: cleanText(labels.paused),
          },
          state: nativeState,
        }),
      );
      lastStateBySession.clear();
      if (status === "started" || status === "updated") {
        lastStateBySession.set(sessionId, JSON.stringify(nativeState));
        return status;
      }
      return status === "disabled" ? "disabled" : "unsupported";
    } catch {
      return "failed";
    }
  });
}

/**
 * Push the focused exercise/set and rest timer to the running activity.
 * Identical consecutive states are skipped, so this is cheap to call from an
 * effect. Resolves "missing" when no activity runs for the session (never
 * started, ended, or dismissed by the user) — it does not start one.
 */
export function updateWorkoutActivity(
  session: WorkoutActivityIdentity,
  state: WorkoutActivityState,
): Promise<WorkoutActivityStatus> {
  return enqueue(async () => {
    if (lastWatchSession) syncWatchWorkout(lastWatchSession, state);
    const bridge = getActivityBridge();
    if (typeof bridge === "string") return bridge;
    const sessionId = workoutActivitySessionId(session);
    const serialized = JSON.stringify(toNativeWorkoutActivityState(state));
    if (lastStateBySession.get(sessionId) === serialized) return "unchanged";
    try {
      const status = await bridge.updateWorkoutActivity(sessionId, serialized);
      if (status === "updated") {
        lastStateBySession.set(sessionId, serialized);
        return "updated";
      }
      lastStateBySession.delete(sessionId);
      return status === "missing" ? "missing" : "unsupported";
    } catch {
      return "failed";
    }
  });
}

/**
 * End the session's activity immediately. Without a session every workout
 * activity is ended (use on app start when no active session exists).
 */
export function endWorkoutActivity(
  session?: WorkoutActivityIdentity | null,
): Promise<WorkoutActivityStatus> {
  return enqueue(async () => {
    syncWatchWorkout(null);
    const bridge = getActivityBridge();
    if (typeof bridge === "string") return bridge;
    const sessionId = session ? workoutActivitySessionId(session) : null;
    if (sessionId) lastStateBySession.delete(sessionId);
    else lastStateBySession.clear();
    try {
      const count = await bridge.endWorkoutActivity(sessionId);
      return count > 0 ? "ended" : "missing";
    } catch {
      return "failed";
    }
  });
}

/** Test-only: reset the in-memory dedupe cache. */
export function resetWorkoutActivityCacheForTests() {
  lastStateBySession.clear();
  lastWatchSession = null;
  queue = Promise.resolve();
}
