import { useEffect, useRef } from "react";
import {
  Easing,
  FadeIn,
  FadeInLeft,
  FadeInRight,
  ZoomIn,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";

import { ZAYMAX_DESIGN } from "@/constants/zaymax-design";

const { motion } = ZAYMAX_DESIGN;
/** Evaluated lazily so partial reanimated test mocks can still import. */
export const easeOut = () => Easing.out(Easing.cubic);

/**
 * Low-key layout animations for the Fokus design. Every helper returns
 * `undefined` when reduce motion is on, so callers can pass the result
 * straight into `entering`.
 */
export function slideIn(direction: 1 | -1, reduceMotion: boolean) {
  if (reduceMotion) return undefined;
  const base = direction === 1 ? FadeInRight : FadeInLeft;
  return base.duration(motion.emphasis).easing(easeOut());
}

export function softFadeIn(reduceMotion: boolean, delay = 0) {
  if (reduceMotion) return undefined;
  return FadeIn.duration(motion.emphasis).delay(delay).easing(easeOut());
}

export function popIn(reduceMotion: boolean) {
  if (reduceMotion) return undefined;
  return ZoomIn.duration(motion.emphasis).easing(easeOut());
}

/**
 * A counter "tick": when `value` changes (and the user is not typing), the
 * content dips in from slightly above and fades up. Skips the first render.
 */
export function useValueTick(
  value: number | string,
  { enabled, direction = 1 }: { enabled: boolean; direction?: 1 | -1 },
) {
  const offset = useSharedValue(0);
  const opacity = useSharedValue(1);
  const previous = useRef(value);
  useEffect(() => {
    if (previous.current === value) return;
    const up =
      typeof value === "number" && typeof previous.current === "number"
        ? value > previous.current
        : direction === 1;
    previous.current = value;
    if (!enabled) return;
    offset.value = up ? 6 : -6;
    opacity.value = 0.45;
    offset.value = withTiming(0, { duration: motion.emphasis, easing: easeOut() });
    opacity.value = withTiming(1, { duration: motion.emphasis, easing: easeOut() });
  }, [value, enabled, direction, offset, opacity]);
  return useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: offset.value }],
  }));
}

/** A one-shot scale pop (e.g. a set chip turning done). */
export function usePop(trigger: boolean, enabled: boolean) {
  const scale = useSharedValue(1);
  const previous = useRef(trigger);
  useEffect(() => {
    const turnedOn = trigger && !previous.current;
    previous.current = trigger;
    if (!turnedOn || !enabled) return;
    scale.value = withSequence(
      withTiming(0.82, { duration: motion.quick, easing: easeOut() }),
      withSpring(1, motion.spring),
    );
  }, [trigger, enabled, scale]);
  return useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
}
