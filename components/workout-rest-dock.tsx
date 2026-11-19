import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import Animated, {
  cancelAnimation,
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { ZAYMAX_DESIGN } from "@/constants/zaymax-design";
import { useGlassPreferences } from "@/lib/glass-preferences";

type WorkoutRestDockProps = {
  hidden: boolean;
  bottom: number;
  height: number;
  onHeightChange: (height: number) => void;
  children: ReactNode;
};

/** Display only; countdown state always stays mounted in the workout screen. */
export function WorkoutRestDock({
  hidden,
  bottom,
  height,
  onHeightChange,
  children,
}: WorkoutRestDockProps) {
  const { reduceMotion } = useGlassPreferences();
  const [present, setPresent] = useState(!hidden);
  const progress = useSharedValue(hidden ? 1 : 0);
  const revision = useRef(0);
  const finishHide = useCallback((request: number) => {
    if (request === revision.current) setPresent(false);
  }, []);

  useEffect(() => {
    const request = ++revision.current;
    cancelAnimation(progress);
    if (!hidden) setPresent(true);
    if (reduceMotion) {
      progress.value = hidden ? 1 : 0;
      setPresent(!hidden);
    } else {
      progress.value = withTiming(
        hidden ? 1 : 0,
        {
          duration: ZAYMAX_DESIGN.motion.standard,
          easing: Easing.out(Easing.cubic),
        },
        (finished) => {
          if (finished && hidden) runOnJS(finishHide)(request);
        },
      );
    }
    return () => {
      revision.current = request + 1;
      cancelAnimation(progress);
    };
  }, [hidden, reduceMotion, progress, finishHide]);

  const motionStyle = useAnimatedStyle(() => ({
    // Translate the native glass, don't animate its ancestor opacity to zero.
    transform: [{ translateY: progress.value * (height + bottom + 40) }],
  }));

  if (!present && hidden) return null;

  return (
    <Animated.View
      testID="workout-rest-dock"
      pointerEvents={hidden ? "none" : "box-none"}
      accessibilityElementsHidden={hidden}
      importantForAccessibility={hidden ? "no-hide-descendants" : "auto"}
      onLayout={(event) => {
        const measuredHeight = event.nativeEvent.layout.height;
        if (measuredHeight > 0 && Math.abs(measuredHeight - height) > 0.5) {
          onHeightChange(measuredHeight);
        }
      }}
      style={[
        {
          position: "absolute",
          left: ZAYMAX_DESIGN.spacing.screen,
          right: ZAYMAX_DESIGN.spacing.screen,
          bottom,
          ...ZAYMAX_DESIGN.shadow,
        },
        motionStyle,
      ]}
    >
      {children}
    </Animated.View>
  );
}
