import { describe, expect, it } from "vitest";

import {
  DEFAULT_FEEDBACK_SETTINGS,
  normalizeFeedbackSettings,
  type FeedbackSettingsInput,
} from "../lib/feedback-settings";

describe("feedback settings normalization", () => {
  it("gives legacy settings the complete safe defaults", () => {
    expect(normalizeFeedbackSettings()).toEqual(DEFAULT_FEEDBACK_SETTINGS);
    expect(normalizeFeedbackSettings({})).toEqual(DEFAULT_FEEDBACK_SETTINGS);
  });

  it("preserves every valid timer and sound choice", () => {
    expect(
      normalizeFeedbackSettings({
        hapticsEnabled: false,
        restTimerEnabled: false,
        soundsEnabled: false,
        soundTheme: "glass",
        soundSetComplete: true,
        soundImprovement: false,
        soundRestComplete: false,
        soundWorkoutComplete: false,
        soundRestInBackground: true,
      }),
    ).toEqual({
      hapticsEnabled: false,
      restTimerEnabled: false,
      soundsEnabled: false,
      soundTheme: "glass",
      soundSetComplete: true,
      soundImprovement: false,
      soundRestComplete: false,
      soundWorkoutComplete: false,
      soundRestInBackground: true,
    });
  });

  it("falls back field by field for corrupted runtime values", () => {
    const malformed = {
      hapticsEnabled: "false",
      restTimerEnabled: "false",
      soundsEnabled: 1,
      soundTheme: "neon",
      soundSetComplete: null,
      soundImprovement: "yes",
      soundRestComplete: {},
      soundWorkoutComplete: [],
      soundRestInBackground: "true",
    } as unknown as FeedbackSettingsInput;
    expect(normalizeFeedbackSettings(malformed)).toEqual(
      DEFAULT_FEEDBACK_SETTINGS,
    );
  });

  it("returns a new object and never mutates its input", () => {
    const input: FeedbackSettingsInput = { soundTheme: "bloom" };
    const normalized = normalizeFeedbackSettings(input);
    expect(normalized).not.toBe(input);
    expect(input).toEqual({ soundTheme: "bloom" });
  });
});
