import * as Haptics from "expo-haptics";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { AppState, Platform } from "react-native";

import {
  normalizeFeedbackSettings,
  type FeedbackSettingsInput,
} from "./feedback-settings";

const INTERACTION_GAP_MS = 90;
const NOTIFICATION_GAP_MS = 650;
const AFTER_NOTIFICATION_GAP_MS = 220;
const SETTINGS_KEY = "zaymax.settings.v1";
let lastInteractionAt = -Infinity;
let lastNotificationAt = -Infinity;
let hapticsEnabled = true;
let preferenceReady = false;
let settingsRevision = 0;

function applyHapticsEnabled(enabled: boolean) {
  const changed = hapticsEnabled !== enabled;
  hapticsEnabled = enabled;
  preferenceReady = true;
  if (!changed) return;
  // Re-enabling should make the next deliberate action immediately tactile.
  lastInteractionAt = -Infinity;
  lastNotificationAt = -Infinity;
}

/** Immediately updates every custom Zaymax haptic without remounting screens. */
export function setHapticsEnabled(enabled: boolean) {
  settingsRevision += 1;
  applyHapticsEnabled(enabled);
}

export function areHapticsEnabled() {
  return preferenceReady && hapticsEnabled;
}

/**
 * Refreshes the runtime switch on cold start, foreground return and data
 * replacement. A newer explicit choice always wins over a slow storage read.
 */
export async function refreshHapticsSetting() {
  const request = ++settingsRevision;
  try {
    const raw = await AsyncStorage.getItem(SETTINGS_KEY);
    let stored: unknown = undefined;
    if (raw) {
      try {
        stored = JSON.parse(raw) as unknown;
      } catch {
        stored = undefined;
      }
    }
    if (request !== settingsRevision) return;
    applyHapticsEnabled(
      normalizeFeedbackSettings(
        stored && typeof stored === "object"
          ? (stored as FeedbackSettingsInput)
          : undefined,
      ).hapticsEnabled,
    );
  } catch {
    // A transient storage failure must not unexpectedly flip the current mode.
  }
}

function canUseHaptics() {
  return (
    preferenceReady &&
    hapticsEnabled &&
    Platform.OS !== "web" &&
    process.env.NODE_ENV !== "test" &&
    AppState.currentState === "active"
  );
}

function safelyTrigger(
  kind: "interaction" | "notification",
  feedback: () => Promise<void>,
) {
  if (!canUseHaptics()) return;
  const now = globalThis.performance?.now?.() ?? Date.now();
  if (kind === "notification") {
    if (now - lastNotificationAt < NOTIFICATION_GAP_MS) return;
    lastNotificationAt = now;
  } else {
    if (
      now - lastInteractionAt < INTERACTION_GAP_MS ||
      now - lastNotificationAt < AFTER_NOTIFICATION_GAP_MS
    )
      return;
    lastInteractionAt = now;
  }
  // Coalesce rapid duplicate signals; never queue a vibration to play later.
  // Semantic completion/warning feedback can still follow a preceding tap.
  try {
    void feedback().catch(() => {
      // Haptics are an enhancement and must never block the requested action.
    });
  } catch {
    // Older or unavailable native implementations can also throw synchronously.
  }
}

export function hapticTap() {
  safelyTrigger("interaction", () =>
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft),
  );
}

export function hapticAction() {
  safelyTrigger("interaction", () =>
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light),
  );
}

export function hapticSelection() {
  safelyTrigger("interaction", () => Haptics.selectionAsync());
}

export function hapticSuccess() {
  safelyTrigger("notification", () =>
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
  );
}

export function hapticWarning() {
  safelyTrigger("notification", () =>
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning),
  );
}

// The module is a process-wide runtime controller. One listener is enough and
// avoids polling storage from every screen that uses tactile feedback.
if (Platform.OS !== "web" && process.env.NODE_ENV !== "test") {
  void refreshHapticsSetting();
  AppState.addEventListener("change", (state) => {
    if (state === "active") void refreshHapticsSetting();
  });
}
