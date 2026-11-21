import { useEffect, useState } from "react";
import { View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";

import { easeOut } from "@/components/motion-presets";
import { ZAYMAX_DESIGN } from "@/constants/zaymax-design";

const ACCENT = ZAYMAX_DESIGN.colors.accent;

/**
 * The calm "done" moment: a gold ring settles in, the check follows and one
 * soft halo breathes outward once. With reduce motion everything is simply
 * shown in its final state.
 */
export function WorkoutFinishMark({
  reduceMotion,
  size = 76,
}: {
  reduceMotion: boolean;
  size?: number;
}) {
  const ring = useSharedValue(reduceMotion ? 1 : 0);
  const check = useSharedValue(reduceMotion ? 1 : 0);
  const halo = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    if (reduceMotion) {
      ring.value = 1;
      check.value = 1;
      halo.value = 1;
      return;
    }
    ring.value = withTiming(1, { duration: 460, easing: easeOut() });
    check.value = withDelay(
      260,
      withTiming(1, { duration: 320, easing: easeOut() }),
    );
    halo.value = withDelay(
      380,
      withTiming(1, { duration: 1100, easing: easeOut() }),
    );
  }, [reduceMotion, ring, check, halo]);

  const ringStyle = useAnimatedStyle(() => ({
    opacity: ring.value,
    transform: [{ scale: 0.72 + 0.28 * ring.value }],
  }));
  const checkStyle = useAnimatedStyle(() => ({
    opacity: check.value,
    transform: [
      { translateY: -size * 0.04 },
      { rotate: "45deg" },
      { scale: 0.6 + 0.4 * check.value },
    ],
  }));
  // Fades from a faint ring to nothing while widening; invisible at rest.
  const haloStyle = useAnimatedStyle(() => ({
    opacity: halo.value >= 1 ? 0 : 0.45 * (1 - halo.value),
    transform: [{ scale: 1 + 0.55 * halo.value }],
  }));

  const checkWidth = size * 0.2;
  const checkHeight = size * 0.38;
  return (
    <View
      testID="workout-finish-mark"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={{
        width: size,
        height: size,
        alignItems: "center",
        justifyContent: "center",
        pointerEvents: "none",
      }}
    >
      {reduceMotion ? null : (
        <Animated.View
          style={[
            {
              position: "absolute",
              width: size,
              height: size,
              borderRadius: size / 2,
              borderWidth: 1.5,
              borderColor: ACCENT,
            },
            haloStyle,
          ]}
        />
      )}
      <Animated.View
        style={[
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            borderWidth: 2,
            borderColor: ACCENT,
            backgroundColor: ZAYMAX_DESIGN.colors.accentSoft,
            alignItems: "center",
            justifyContent: "center",
          },
          ringStyle,
        ]}
      >
        <Animated.View
          style={[
            {
              width: checkWidth,
              height: checkHeight,
              borderRightWidth: 3,
              borderBottomWidth: 3,
              borderColor: ACCENT,
              borderBottomRightRadius: 2,
            },
            checkStyle,
          ]}
        />
      </Animated.View>
    </View>
  );
}

/**
 * Counts a number up from zero once, gently easing out. Returns the final
 * value immediately (and on every later render) when animation is disabled.
 */
export function useCountUp(target: number, enabled: boolean, duration = 900) {
  const [shown, setShown] = useState(enabled ? 0 : target);
  useEffect(() => {
    if (!enabled || !Number.isFinite(target) || target <= 0) {
      setShown(target);
      return;
    }
    const raf = globalThis.requestAnimationFrame;
    const cancel = globalThis.cancelAnimationFrame;
    if (typeof raf !== "function") {
      setShown(target);
      return;
    }
    let frame = 0;
    let start: number | null = null;
    const step = (now: number) => {
      start ??= now;
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setShown(progress >= 1 ? target : target * eased);
      if (progress < 1) frame = raf(step);
    };
    frame = raf(step);
    return () => {
      if (typeof cancel === "function") cancel(frame);
    };
  }, [target, enabled, duration]);
  return shown;
}
