import React, { useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { ZAYMAX_DESIGN } from "@/constants/zaymax-design";
import { useColors } from "@/hooks/use-colors";
import { useGlassPreferences } from "@/lib/glass-preferences";

/** Hold long enough that a swipe or pocket brush cannot finish a set. */
export const HOLD_COMPLETE_MS = 1000;
const FILL_RESET_MS = 140;

type HoldCompleteSetButtonProps = {
  testID?: string;
  accessibilityRole?: "checkbox";
  checked: boolean;
  disabled?: boolean;
  label: string;
  accessibilityLabel: string;
  accessibilityHint?: string;
  onComplete: () => void;
};

export function HoldCompleteSetButton({
  testID,
  checked,
  disabled = false,
  label,
  accessibilityLabel,
  accessibilityHint,
  onComplete,
}: HoldCompleteSetButtonProps) {
  const { reduceMotion } = useGlassPreferences();
  const colors = useColors("dark");
  const fill = useSharedValue(0);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holding = useRef(false);
  const completedThisHold = useRef(false);
  const pointerGesture = useRef(false);
  const [holdingUi, setHoldingUi] = useState(false);

  const clearHoldTimer = () => {
    if (holdTimer.current == null) return;
    clearTimeout(holdTimer.current);
    holdTimer.current = null;
  };

  const resetFill = () => {
    cancelAnimation(fill);
    fill.value = reduceMotion
      ? 0
      : withTiming(0, {
          duration: FILL_RESET_MS,
          easing: Easing.out(Easing.cubic),
        });
  };

  const cancelHold = () => {
    clearHoldTimer();
    holding.current = false;
    setHoldingUi(false);
    resetFill();
  };

  const startHold = () => {
    if (disabled) return;
    pointerGesture.current = true;
    completedThisHold.current = false;
    holding.current = true;
    setHoldingUi(true);
    cancelAnimation(fill);
    fill.value = reduceMotion
      ? 1
      : withTiming(1, {
          duration: HOLD_COMPLETE_MS,
          easing: Easing.linear,
        });
    clearHoldTimer();
    holdTimer.current = setTimeout(() => {
      holdTimer.current = null;
      if (!holding.current || completedThisHold.current || disabled) return;
      completedThisHold.current = true;
      holding.current = false;
      fill.value = 1;
      onComplete();
    }, HOLD_COMPLETE_MS);
  };

  useEffect(() => () => clearHoldTimer(), []);

  const fillStyle = useAnimatedStyle(() => ({
    width: `${Math.max(0, Math.min(1, fill.value)) * 100}%`,
  }));

  return (
    <Pressable
      testID={testID}
      disabled={disabled}
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled }}
      aria-checked={checked}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      pressRetentionOffset={0}
      onPressIn={startHold}
      onPressOut={cancelHold}
      onPress={() => {
        // Finger completion happens only after the hold timer. A leftover
        // pointer gesture must not complete the set on release.
        if (pointerGesture.current) {
          pointerGesture.current = false;
          return;
        }
        if (!disabled) onComplete();
      }}
      style={{
        width: "100%",
        marginTop: 20,
        minHeight: 58,
        overflow: "hidden",
        alignItems: "center",
        justifyContent: "center",
        borderRadius: ZAYMAX_DESIGN.radius.round,
        borderCurve: "continuous",
        backgroundColor: ZAYMAX_DESIGN.colors.surfaceRaised,
        opacity: disabled ? 0.4 : 1,
      }}
    >
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: 0,
          bottom: 0,
        }}
      >
        <Animated.View
          testID="active-complete-set-fill"
          style={[
            {
              height: "100%",
              backgroundColor: ZAYMAX_DESIGN.colors.gold,
            },
            fillStyle,
          ]}
        />
      </View>
      <Text
        style={{
          ...ZAYMAX_DESIGN.typography.button,
          fontSize: 17,
          color: holdingUi
            ? ZAYMAX_DESIGN.colors.onAction
            : checked
              ? colors.foreground
              : ZAYMAX_DESIGN.colors.gold,
          zIndex: 1,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}
