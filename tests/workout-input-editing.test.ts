import { describe, expect, it } from "vitest";

import {
  INITIAL_WORKOUT_INPUT_EDITING_STATE,
  isWorkoutInputEditing,
  reduceWorkoutInputEditing,
} from "../lib/workout-input-editing";

const repsField = "bench:0:reps";
const weightField = "bench:0:weight";

describe("workout input editing visibility", () => {
  it("starts with the rest timer visible before any editing", () => {
    expect(INITIAL_WORKOUT_INPUT_EDITING_STATE).toEqual({
      focusedFieldId: null,
      keyboardVisible: false,
    });
    expect(isWorkoutInputEditing(INITIAL_WORKOUT_INPUT_EDITING_STATE)).toBe(false);
  });

  it("hides the timer immediately on focus, before keyboard events arrive", () => {
    const focused = reduceWorkoutInputEditing(
      INITIAL_WORKOUT_INPUT_EDITING_STATE,
      { type: "focus", fieldId: repsField },
    );

    expect(focused).toEqual({
      focusedFieldId: repsField,
      keyboardVisible: false,
    });
    expect(isWorkoutInputEditing(focused)).toBe(true);
  });

  it.each([false, true])(
    "ignores a delayed blur from the previous field (keyboard visible: %s)",
    (keyboardVisible) => {
      let state = reduceWorkoutInputEditing(
        INITIAL_WORKOUT_INPUT_EDITING_STATE,
        { type: "focus", fieldId: repsField },
      );
      state = reduceWorkoutInputEditing(state, {
        type: "keyboard",
        visible: keyboardVisible,
      });
      state = reduceWorkoutInputEditing(state, {
        type: "focus",
        fieldId: weightField,
      });
      state = reduceWorkoutInputEditing(state, {
        type: "blur",
        fieldId: repsField,
      });

      expect(state).toEqual({
        focusedFieldId: weightField,
        keyboardVisible,
      });
      expect(isWorkoutInputEditing(state)).toBe(true);
    },
  );

  it("keeps the timer hidden after blur while the software keyboard is still open", () => {
    const afterBlur = reduceWorkoutInputEditing(
      { focusedFieldId: weightField, keyboardVisible: true },
      { type: "blur", fieldId: weightField },
    );

    expect(afterBlur).toEqual({
      focusedFieldId: null,
      keyboardVisible: true,
    });
    expect(isWorkoutInputEditing(afterBlur)).toBe(true);

    const afterHide = reduceWorkoutInputEditing(afterBlur, {
      type: "keyboard",
      visible: false,
    });
    expect(isWorkoutInputEditing(afterHide)).toBe(false);
  });

  it("restores the timer on Android keyboard dismissal without a blur event", () => {
    const afterHide = reduceWorkoutInputEditing(
      { focusedFieldId: weightField, keyboardVisible: true },
      { type: "keyboard", visible: false },
    );

    expect(afterHide).toEqual(INITIAL_WORKOUT_INPUT_EDITING_STATE);
    expect(isWorkoutInputEditing(afterHide)).toBe(false);
  });

  it("supports focusing and leaving a field with a hardware keyboard", () => {
    const focused = reduceWorkoutInputEditing(
      INITIAL_WORKOUT_INPUT_EDITING_STATE,
      { type: "focus", fieldId: weightField },
    );
    expect(isWorkoutInputEditing(focused)).toBe(true);

    const blurred = reduceWorkoutInputEditing(focused, {
      type: "blur",
      fieldId: weightField,
    });
    expect(blurred).toEqual(INITIAL_WORKOUT_INPUT_EDITING_STATE);
    expect(isWorkoutInputEditing(blurred)).toBe(false);
  });

  it("does not clear a fresh focus when an initial false keyboard snapshot arrives", () => {
    const focused = reduceWorkoutInputEditing(
      INITIAL_WORKOUT_INPUT_EDITING_STATE,
      { type: "focus", fieldId: repsField },
    );
    const afterSnapshot = reduceWorkoutInputEditing(focused, {
      type: "keyboard",
      visible: false,
    });

    expect(afterSnapshot).toEqual(focused);
    expect(isWorkoutInputEditing(afterSnapshot)).toBe(true);
  });

  it("keeps the current field when the keyboard becomes visible", () => {
    const afterShow = reduceWorkoutInputEditing(
      { focusedFieldId: repsField, keyboardVisible: false },
      { type: "keyboard", visible: true },
    );

    expect(afterShow).toEqual({
      focusedFieldId: repsField,
      keyboardVisible: true,
    });
    expect(isWorkoutInputEditing(afterShow)).toBe(true);
  });

  it("also hides the timer when a keyboard is visible without a reported field focus", () => {
    const afterShow = reduceWorkoutInputEditing(
      INITIAL_WORKOUT_INPUT_EDITING_STATE,
      { type: "keyboard", visible: true },
    );

    expect(afterShow.focusedFieldId).toBeNull();
    expect(isWorkoutInputEditing(afterShow)).toBe(true);
  });

  it.each<Parameters<typeof reduceWorkoutInputEditing>[1]>([
    { type: "focus", fieldId: weightField },
    { type: "blur", fieldId: repsField },
    { type: "blur", fieldId: weightField },
    { type: "keyboard", visible: true },
    { type: "keyboard", visible: false },
  ])("does not mutate the previous state or event: %j", (event) => {
    const previous = Object.freeze({
      focusedFieldId: repsField,
      keyboardVisible: true,
    });
    const previousSnapshot = { ...previous };
    const frozenEvent = Object.freeze({ ...event });
    const eventSnapshot = { ...frozenEvent };

    reduceWorkoutInputEditing(previous, frozenEvent);

    expect(previous).toEqual(previousSnapshot);
    expect(frozenEvent).toEqual(eventSnapshot);
    expect(INITIAL_WORKOUT_INPUT_EDITING_STATE).toEqual({
      focusedFieldId: null,
      keyboardVisible: false,
    });
  });
});
