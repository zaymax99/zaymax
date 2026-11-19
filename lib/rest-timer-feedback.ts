import { AppState } from "react-native";

import { playAppSound } from "./app-sounds";
import {
  normalizeFeedbackSettings,
  type FeedbackSettings,
  type FeedbackSettingsInput,
} from "./feedback-settings";
import { hapticWarning } from "./haptics";

type RestFeedbackInput = {
  endsAt: string;
  sessionId: string;
  settings: FeedbackSettingsInput;
};

type RestFeedback = {
  key: string;
  deadline: number;
  settings: FeedbackSettings;
  foreground: boolean;
  foregroundSince: number;
  timeout: ReturnType<typeof setTimeout> | null;
  subscription: { remove(): void } | null;
};

const MAX_LATENESS_MS = 2000;
const MAX_TIMEOUT_MS = 2_147_483_647;
const consumed = new Set<string>();
let current: RestFeedback | null = null;

function rememberConsumed(key: string) {
  consumed.add(key);
  // Bound lifetime bookkeeping. Expired inputs are always rejected separately.
  if (consumed.size > 64) consumed.delete(consumed.values().next().value!);
}

function retire(timer: RestFeedback, completed: boolean) {
  if (completed) rememberConsumed(timer.key);
  if (current === timer) current = null;
  if (timer.timeout !== null) clearTimeout(timer.timeout);
  timer.timeout = null;
  const subscription = timer.subscription;
  timer.subscription = null;
  try {
    subscription?.remove();
  } catch {
    // Optional native feedback must not interrupt timer/reset/workout actions.
  }
}

/**
 * Shared by the module timeout and the visible workout's countdown. Consumes the
 * deadline before triggering feedback, so either order produces at most one cue.
 */
export function flushForegroundRestFeedback(expectedEnd?: string): void {
  try {
    const timer = current;
    if (!timer) return;
    if (expectedEnd !== undefined && Date.parse(expectedEnd) !== timer.deadline)
      return;
    const now = Date.now();
    if (now < timer.deadline) return;

    retire(timer, true);
    if (
      !timer.settings.restTimerEnabled ||
      !timer.foreground ||
      AppState.currentState !== "active" ||
      timer.foregroundSince >= timer.deadline ||
      now - timer.deadline >= MAX_LATENESS_MS
    )
      return;

    // Turning sounds off must not change the existing haptic timer feedback.
    try {
      hapticWarning();
    } catch {}
    if (timer.settings.soundsEnabled && timer.settings.soundRestComplete) {
      try {
        void playAppSound("restComplete", timer.settings).catch(
          () => undefined,
        );
      } catch {}
    }
  } catch {
    // Feedback is supplementary, never a prerequisite for updating workout data.
  }
}

function arm(timer: RestFeedback) {
  const remaining = Math.max(0, timer.deadline - Date.now());
  timer.timeout = setTimeout(
    () => {
      if (current !== timer) return;
      timer.timeout = null;
      // If the wall clock was moved backwards, keep waiting for the real deadline.
      if (Date.now() < timer.deadline) arm(timer);
      else flushForegroundRestFeedback();
    },
    Math.min(remaining, MAX_TIMEOUT_MS),
  );
}

/**
 * One foreground timer owned by the app, not by a mounted workout route. It
 * survives navigation to Home/Journal and never polls storage or needs permission.
 * System background notifications are intentionally managed elsewhere.
 */
export function syncForegroundRestFeedback(input?: RestFeedbackInput): void {
  try {
    const now = Date.now();
    if (!input) {
      if (current) retire(current, current.deadline <= now);
      return;
    }
    const deadline = Date.parse(input.endsAt);
    const key = JSON.stringify([input.sessionId, deadline]);
    const settings = normalizeFeedbackSettings(input.settings);
    if (
      !Number.isFinite(deadline) ||
      !input.sessionId ||
      !settings.restTimerEnabled ||
      deadline <= now ||
      consumed.has(key)
    ) {
      if (current) retire(current, current.deadline <= now);
      if (Number.isFinite(deadline) && deadline <= now) rememberConsumed(key);
      return;
    }
    if (current?.key === key) {
      // A settings/theme rerender must not reset foreground continuity or queue
      // a second cue. Snapshot normalized values, never retain mutable settings.
      current.settings = settings;
      return;
    }
    if (current) retire(current, current.deadline <= now);
    const foreground = AppState.currentState === "active";
    const timer: RestFeedback = {
      key,
      deadline,
      settings,
      foreground,
      foregroundSince: foreground ? now : Infinity,
      timeout: null,
      subscription: null,
    };
    current = timer;
    timer.subscription = AppState.addEventListener("change", (state) => {
      if (current !== timer) return;
      const active = state === "active";
      if (active && !timer.foreground) timer.foregroundSince = Date.now();
      else if (!active) timer.foregroundSince = Infinity;
      timer.foreground = active;
      // Never replay the OS cue when the phone is unlocked just after its end.
      if (Date.now() >= timer.deadline) flushForegroundRestFeedback();
    });
    arm(timer);
  } catch {
    if (current) retire(current, false);
  }
}
