import { Asset } from "expo-asset";
import { AppState, Platform } from "react-native";
import {
  normalizeFeedbackSettings,
  type FeedbackSettingsInput,
} from "./feedback-settings";
import {
  APP_SOUND_ASSETS,
  APP_SOUND_DURATION_MS,
  type AppSoundEvent,
} from "./sound-assets";

export type { AppSoundEvent } from "./sound-assets";

/** Foreground playback gain. Mute, Silent Mode and per-event toggles stay unchanged. */
export const APP_SOUND_VOLUME = 0.82;
const MIN_EVENT_GAP_MS = 180;
const MAX_START_DELAY_MS = 1200;
const PRIORITY: Record<AppSoundEvent, number> = {
  setComplete: 1,
  improvement: 2,
  restComplete: 3,
  workoutComplete: 4,
};
const SETTING: Record<AppSoundEvent, keyof FeedbackSettingsInput> = {
  setComplete: "soundSetComplete",
  improvement: "soundImprovement",
  restComplete: "soundRestComplete",
  workoutComplete: "soundWorkoutComplete",
};

type Playback = {
  priority: number;
  requestedAt: number;
  dispose: (() => void)[];
};
let current: Playback | null = null;
let lastRequestedAt = -Infinity;
let lastPriority = 0;
let nativeAudio: Promise<typeof import("expo-audio")> | null = null;

function isForeground() {
  // React Native briefly exposes a null AppState while the native lifecycle is
  // still being resolved. Treating that as foreground can leak a workout sound
  // during a cold start or while iOS is still handing the app off. Web has its
  // own visibility signal and therefore keeps the previous fallback behavior.
  if (Platform.OS !== "web") return AppState.currentState === "active";
  if (AppState.currentState && AppState.currentState !== "active") return false;
  return (
    typeof document === "undefined" || document.visibilityState !== "hidden"
  );
}

function finish(playback: Playback) {
  if (current === playback) current = null;
  for (const dispose of playback.dispose.splice(0)) {
    // Audio is optional feedback: disposal must never interrupt an app action.
    try {
      dispose();
    } catch {}
  }
}

/** Stops previews/effects, including a player whose native module is still loading. */
export function stopAppSounds(): void {
  if (current) finish(current);
  lastRequestedAt = -Infinity;
  lastPriority = 0;
}

async function getNativeAudio() {
  if (!nativeAudio) {
    // Old installed binaries may not contain ExpoAudio yet. Never require it at
    // module evaluation time: this failure is caught by playAppSound instead.
    nativeAudio = import("expo-audio")
      .then(async (audio) => {
        await audio.setAudioModeAsync({
          playsInSilentMode: false,
          interruptionMode: "mixWithOthers",
          shouldPlayInBackground: false,
          allowsRecording: false,
          allowsBackgroundRecording: false,
          shouldRouteThroughEarpiece: false,
        });
        return audio;
      })
      .catch((error: unknown) => {
        nativeAudio = null;
        throw error;
      });
  }
  return nativeAudio;
}

/**
 * Offline feedback; no microphone, background audio or music ducking.
 * Preview bypasses only ZAYMAX's category/master toggles, never iOS silent mode.
 * No sounds are queued: a delayed or lower-priority effect is simply omitted.
 */
export async function playAppSound(
  event: AppSoundEvent,
  settings?: FeedbackSettingsInput | null,
  options?: { preview?: boolean },
): Promise<void> {
  let playback: Playback | null = null;
  try {
    const normalized = normalizeFeedbackSettings(settings);
    const priority = PRIORITY[event];
    if (!priority || !isForeground()) return;
    if (
      !options?.preview &&
      (!normalized.soundsEnabled ||
        !normalized[SETTING[event]] ||
        (event === "restComplete" && !normalized.restTimerEnabled))
    ) {
      return;
    }

    const requestedAt = Date.now();
    if (!options?.preview) {
      if (current && priority <= current.priority) return;
      if (
        // A backwards clock correction must not mute events until wall time catches up.
        requestedAt >= lastRequestedAt &&
        requestedAt - lastRequestedAt < MIN_EVENT_GAP_MS &&
        priority <= lastPriority
      ) {
        return;
      }
    }
    if (current) finish(current);
    playback = { priority, requestedAt, dispose: [] };
    current = playback;
    lastRequestedAt = requestedAt;
    lastPriority = priority;
    const slot = playback;

    const appStateSubscription = AppState.addEventListener(
      "change",
      (state) => {
        if (state !== "active") finish(slot);
      },
    );
    slot.dispose.push(() => appStateSubscription.remove());
    if (Platform.OS === "web" && typeof document !== "undefined") {
      const onVisibility = () => {
        if (document.visibilityState === "hidden") finish(slot);
      };
      document.addEventListener("visibilitychange", onVisibility);
      slot.dispose.push(() =>
        document.removeEventListener("visibilitychange", onVisibility),
      );
    }
    // Also releases a failed/never-loaded player even without a finish event.
    const timeout = setTimeout(
      () => finish(slot),
      MAX_START_DELAY_MS + APP_SOUND_DURATION_MS[event] + 200,
    );
    slot.dispose.push(() => clearTimeout(timeout));
    const source = APP_SOUND_ASSETS[normalized.soundTheme][event];

    if (Platform.OS === "web") {
      if (typeof Audio === "undefined") {
        finish(slot);
        return;
      }
      const asset = Asset.fromModule(source);
      const player = new Audio(asset.localUri ?? asset.uri);
      player.volume = APP_SOUND_VOLUME;
      player.loop = false;
      player.onended = () => finish(slot);
      player.onerror = () => finish(slot);
      slot.dispose.push(() => {
        player.onended = null;
        player.onerror = null;
        player.pause();
        player.removeAttribute("src");
        player.load();
      });
      // Call immediately within the browser's user gesture. ExpoAudio 1.1's
      // web play() discards this promise, so handle autoplay rejection here.
      await player.play();
      return;
    }

    const audio = await getNativeAudio();
    if (
      current !== slot ||
      !isForeground() ||
      Date.now() - slot.requestedAt > MAX_START_DELAY_MS
    ) {
      finish(slot);
      return;
    }
    const player = audio.createAudioPlayer(source, {
      updateInterval: 100,
      downloadFirst: false,
      keepAudioSessionActive: false,
    });
    slot.dispose.push(() => player.remove());
    player.volume = APP_SOUND_VOLUME;
    player.loop = false;
    const subscription = player.addListener(
      "playbackStatusUpdate",
      (status) => {
        if (status.didJustFinish) finish(slot);
      },
    );
    slot.dispose.unshift(() => subscription.remove());
    player.play();
  } catch {
    if (playback) finish(playback);
  }
}
