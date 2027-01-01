import { forwardRef, useEffect, useState } from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  type PressableProps,
  type View,
} from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";

import { ZAYMAX_DESIGN } from "@/constants/zaymax-design";
import { useGlassPreferences } from "@/lib/glass-preferences";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
// A small compression, not a bounce: fast contact, slightly softer release.
const PRESS_SCALE = 0.988;
const PRESS_DURATION_MS = 80;
const RELEASE_DURATION_MS = 135;

type MotionPressableProps = PressableProps & {
  /** Native interactive glass already supplies its own touch response. */
  animatePress?: boolean;
  /**
   * "emphasis" for primary actions: a slightly deeper press that settles with
   * a soft spring. Ordinary controls keep the subtle default.
   */
  pressFeel?: "subtle" | "emphasis";
};

export const MotionPressable = forwardRef<View, MotionPressableProps>(
  function MotionPressable(
    {
      animatePress = true,
      pressFeel = "subtle",
      disabled,
      onPressIn,
      onPressOut,
      onHoverIn,
      onHoverOut,
      style,
      ...props
    },
    ref,
  ) {
    const { reduceMotion } = useGlassPreferences();
    const [pressed, setPressed] = useState(false);
    const [hovered, setHovered] = useState(false);
    const scale = useSharedValue(1);
    const pressState = { pressed, hovered };
    const resolvedStyle =
      typeof style === "function" ? style(pressState) : style;
    const baseTransform = StyleSheet.flatten(resolvedStyle)?.transform;
    const transforms = Array.isArray(baseTransform) ? baseTransform : [];
    const canAnimate =
      animatePress &&
      !reduceMotion &&
      !disabled &&
      typeof baseTransform !== "string";
    const animatedStyle = useAnimatedStyle(() =>
      canAnimate ? { transform: [...transforms, { scale: scale.value }] } : {},
    );
    // RN Web 0.21 drops the native accessibilityState object. Supply only
    // defined ARIA states, retaining explicit ARIA overrides (including false).
    const state = props.accessibilityState;
    const webAccessibility =
      Platform.OS === "web"
        ? {
            ...(props["aria-checked"] === undefined &&
            state?.checked !== undefined
              ? { "aria-checked": state.checked }
              : {}),
            ...(props["aria-selected"] === undefined &&
            state?.selected !== undefined
              ? { "aria-selected": state.selected }
              : {}),
            ...(props["aria-disabled"] === undefined &&
            state?.disabled !== undefined
              ? { "aria-disabled": state.disabled }
              : {}),
            ...(props["aria-busy"] === undefined && state?.busy !== undefined
              ? { "aria-busy": state.busy }
              : {}),
            ...(props["aria-expanded"] === undefined &&
            state?.expanded !== undefined
              ? { "aria-expanded": state.expanded }
              : {}),
            // Web Pressable overwrites aria-disabled with its functional `disabled`
            // prop. This supported View alias preserves a semantic-only disabled
            // state without changing whether the original press handler can run.
            ...((disabled ?? props["aria-disabled"] ?? state?.disabled) !==
            undefined
              ? {
                  accessibilityDisabled:
                    disabled ?? props["aria-disabled"] ?? state?.disabled,
                }
              : {}),
          }
        : {};

    useEffect(() => {
      if (!canAnimate) {
        cancelAnimation(scale);
        scale.value = 1;
      }
      if (disabled) setPressed(false);
    }, [canAnimate, disabled, scale]);

    useEffect(() => () => cancelAnimation(scale), [scale]);

    return (
      <AnimatedPressable
        {...props}
        {...webAccessibility}
        ref={ref}
        disabled={disabled}
        style={[resolvedStyle, animatedStyle]}
        onHoverIn={(event) => {
          setHovered(true);
          onHoverIn?.(event);
        }}
        onHoverOut={(event) => {
          setHovered(false);
          onHoverOut?.(event);
        }}
        onPressIn={(event) => {
          setPressed(true);
          if (canAnimate) {
            const target =
              pressFeel === "emphasis"
                ? ZAYMAX_DESIGN.motion.pressScaleEmphasis
                : PRESS_SCALE;
            scale.value = withTiming(target, {
              duration: PRESS_DURATION_MS,
              easing: Easing.out(Easing.cubic),
            });
          }
          onPressIn?.(event);
        }}
        onPressOut={(event) => {
          setPressed(false);
          if (canAnimate) {
            scale.value =
              pressFeel === "emphasis"
                ? withSpring(1, ZAYMAX_DESIGN.motion.spring)
                : withTiming(1, {
                    duration: RELEASE_DURATION_MS,
                    easing: Easing.out(Easing.cubic),
                  });
          }
          onPressOut?.(event);
        }}
      />
    );
  },
);
