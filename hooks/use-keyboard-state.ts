import { useEffect, useState } from "react";
import { Keyboard, Platform } from "react-native";

/** Shared by floating controls so they agree on the space above the keyboard. */
export function useKeyboardState({ waitForDidHide = false } = {}) {
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    if (Platform.OS === "web" && typeof window !== "undefined") {
      let blurTimeout: ReturnType<typeof setTimeout> | undefined;
      const isTextField = (target: EventTarget | null) => {
        const element = target as HTMLElement | null;
        return Boolean(
          element &&
          (element.tagName === "INPUT" || element.tagName === "TEXTAREA"),
        );
      };
      const handleFocusIn = (event: FocusEvent) => {
        if (blurTimeout) clearTimeout(blurTimeout);
        // Moving from an input to a button cancels the deferred blur as well.
        // Always resolve the new target, or the tab bar stays hidden forever.
        setIsVisible(isTextField(event.target));
      };
      const handleFocusOut = () => {
        if (blurTimeout) clearTimeout(blurTimeout);
        blurTimeout = window.setTimeout(() => {
          setIsVisible(isTextField(document.activeElement));
        }, 120);
      };
      setIsVisible(isTextField(document.activeElement));
      window.addEventListener("focusin", handleFocusIn);
      window.addEventListener("focusout", handleFocusOut);
      return () => {
        if (blurTimeout) clearTimeout(blurTimeout);
        window.removeEventListener("focusin", handleFocusIn);
        window.removeEventListener("focusout", handleFocusOut);
      };
    }

    let visible = Keyboard.isVisible();
    setIsVisible(visible);
    setKeyboardHeight(Keyboard.metrics()?.height ?? 0);
    const show = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow",
      (event) => {
        visible = true;
        setKeyboardHeight(event.endCoordinates?.height ?? 0);
        setIsVisible(true);
      },
    );
    const hide = Keyboard.addListener(
      Platform.OS === "ios" && !waitForDidHide
        ? "keyboardWillHide"
        : "keyboardDidHide",
      () => {
        visible = false;
        setIsVisible(false);
        setKeyboardHeight(0);
      },
    );
    // iOS may resize a visible keyboard (type/predictive bar/rotation) without
    // showing it again. Follow its frame, but leave show/hide timing in charge
    // of visibility so a late frame event cannot resurrect floating controls.
    const frame =
      Platform.OS === "ios"
        ? Keyboard.addListener("keyboardWillChangeFrame", (event) => {
            if (visible) setKeyboardHeight(event.endCoordinates?.height ?? 0);
          })
        : undefined;
    return () => {
      show.remove();
      hide.remove();
      frame?.remove();
    };
  }, [waitForDidHide]);

  return { keyboardHeight, isVisible };
}
