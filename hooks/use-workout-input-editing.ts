import { useCallback, useEffect, useReducer, useRef } from "react";

import { useKeyboardState } from "@/hooks/use-keyboard-state";
import {
  INITIAL_WORKOUT_INPUT_EDITING_STATE,
  isWorkoutInputEditing,
  reduceWorkoutInputEditing,
} from "@/lib/workout-input-editing";

/** Hide floating UI for both software-keyboard input and hardware-keyboard focus. */
export function useWorkoutInputEditing() {
  const { isVisible } = useKeyboardState({ waitForDidHide: true });
  const [state, dispatch] = useReducer(
    reduceWorkoutInputEditing,
    INITIAL_WORKOUT_INPUT_EDITING_STATE,
  );
  const blurTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const focusedField = useRef<string | null>(null);
  const previousKeyboardVisible = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    if (previousKeyboardVisible.current && !isVisible) {
      focusedField.current = null;
      if (blurTimeout.current) clearTimeout(blurTimeout.current);
    }
    previousKeyboardVisible.current = isVisible;
    dispatch({ type: "keyboard", visible: isVisible });
  }, [isVisible]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (blurTimeout.current) clearTimeout(blurTimeout.current);
    };
  }, []);

  const onInputFocusChange = useCallback(
    (fieldId: string, focused: boolean) => {
      if (!mounted.current) return;
      if (focused) {
        if (blurTimeout.current) clearTimeout(blurTimeout.current);
        focusedField.current = fieldId;
        dispatch({ type: "focus", fieldId });
        return;
      }
      // Removing a different set must not cancel the focused field's pending blur.
      if (focusedField.current !== fieldId) return;
      if (blurTimeout.current) clearTimeout(blurTimeout.current);
      // A -> B must not briefly show the dock between two native focus events.
      blurTimeout.current = setTimeout(() => {
        if (mounted.current && focusedField.current === fieldId) {
          focusedField.current = null;
          dispatch({ type: "blur", fieldId });
        }
      }, 100);
    },
    [],
  );

  return {
    editingNumbers: isVisible || isWorkoutInputEditing(state),
    onInputFocusChange,
  };
}
