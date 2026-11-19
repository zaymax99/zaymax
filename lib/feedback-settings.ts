export type SoundTheme = "silk" | "bloom" | "glass";

export type FeedbackSettings = {
  hapticsEnabled: boolean;
  restTimerEnabled: boolean;
  soundsEnabled: boolean;
  soundTheme: SoundTheme;
  soundSetComplete: boolean;
  soundImprovement: boolean;
  soundRestComplete: boolean;
  soundWorkoutComplete: boolean;
  soundRestInBackground: boolean;
};

export type FeedbackSettingsInput = Partial<FeedbackSettings>;

export const DEFAULT_FEEDBACK_SETTINGS: Readonly<FeedbackSettings> = {
  hapticsEnabled: true,
  restTimerEnabled: true,
  soundsEnabled: true,
  soundTheme: "silk",
  soundSetComplete: false,
  soundImprovement: true,
  soundRestComplete: true,
  soundWorkoutComplete: true,
  soundRestInBackground: false,
};

const SOUND_THEMES = new Set<SoundTheme>(["silk", "bloom", "glass"]);

/** Resolve legacy/partial settings without mutating the caller's object. */
export function normalizeFeedbackSettings(
  settings?: FeedbackSettingsInput | null,
): FeedbackSettings {
  return {
    hapticsEnabled:
      typeof settings?.hapticsEnabled === "boolean"
        ? settings.hapticsEnabled
        : DEFAULT_FEEDBACK_SETTINGS.hapticsEnabled,
    restTimerEnabled:
      typeof settings?.restTimerEnabled === "boolean"
        ? settings.restTimerEnabled
        : DEFAULT_FEEDBACK_SETTINGS.restTimerEnabled,
    soundsEnabled:
      typeof settings?.soundsEnabled === "boolean"
        ? settings.soundsEnabled
        : DEFAULT_FEEDBACK_SETTINGS.soundsEnabled,
    soundTheme: SOUND_THEMES.has(settings?.soundTheme as SoundTheme)
      ? (settings!.soundTheme as SoundTheme)
      : DEFAULT_FEEDBACK_SETTINGS.soundTheme,
    soundSetComplete:
      typeof settings?.soundSetComplete === "boolean"
        ? settings.soundSetComplete
        : DEFAULT_FEEDBACK_SETTINGS.soundSetComplete,
    soundImprovement:
      typeof settings?.soundImprovement === "boolean"
        ? settings.soundImprovement
        : DEFAULT_FEEDBACK_SETTINGS.soundImprovement,
    soundRestComplete:
      typeof settings?.soundRestComplete === "boolean"
        ? settings.soundRestComplete
        : DEFAULT_FEEDBACK_SETTINGS.soundRestComplete,
    soundWorkoutComplete:
      typeof settings?.soundWorkoutComplete === "boolean"
        ? settings.soundWorkoutComplete
        : DEFAULT_FEEDBACK_SETTINGS.soundWorkoutComplete,
    soundRestInBackground:
      typeof settings?.soundRestInBackground === "boolean"
        ? settings.soundRestInBackground
        : DEFAULT_FEEDBACK_SETTINGS.soundRestInBackground,
  };
}
