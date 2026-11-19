export type WorkoutInputEditingState = {
  focusedFieldId: string | null;
  keyboardVisible: boolean;
};

export const INITIAL_WORKOUT_INPUT_EDITING_STATE: WorkoutInputEditingState = {
  focusedFieldId: null,
  keyboardVisible: false,
};

type EditingEvent =
  | { type: "focus"; fieldId: string }
  | { type: "blur"; fieldId: string }
  | { type: "keyboard"; visible: boolean };

export function reduceWorkoutInputEditing(
  state: WorkoutInputEditingState,
  event: EditingEvent,
): WorkoutInputEditingState {
  if (event.type === "focus")
    return { ...state, focusedFieldId: event.fieldId };
  if (event.type === "blur") {
    return state.focusedFieldId === event.fieldId
      ? { ...state, focusedFieldId: null }
      : state;
  }
  return {
    keyboardVisible: event.visible,
    // Android Back can close the keyboard without blurring the TextInput.
    // An initial false notification must not undo a newly focused field.
    focusedFieldId:
      state.keyboardVisible && !event.visible ? null : state.focusedFieldId,
  };
}

export function isWorkoutInputEditing(state: WorkoutInputEditingState) {
  return state.keyboardVisible || state.focusedFieldId !== null;
}
