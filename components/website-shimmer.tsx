import { useEffect, useState } from "react";
import { AppState, Platform, StyleSheet, Text, View } from "react-native";
import { useIsFocused } from "@react-navigation/native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";

import { ZAYMAX_DESIGN } from "@/constants/zaymax-design";
import { useGlassPreferences } from "@/lib/glass-preferences";

const WEBSITE = "zaymax.net";
const SWEEP_MS = 1000;
const PAUSE_MS = 500;
const SHINE_BANDS = [
  { fraction: 1, opacity: 0.24 },
  { fraction: 0.62, opacity: 0.44 },
  { fraction: 0.26, opacity: 1 },
] as const;

/** The fixed lettering is highlighted, never the background behind it. */
export function WebsiteShimmer({ animate = true }: { animate?: boolean }) {
  const { reduceMotion } = useGlassPreferences();
  const isFocused = useIsFocused();
  const [textWidth, setTextWidth] = useState(0);
  const progress = useSharedValue(0);
  const motionEnabled = animate && isFocused && !reduceMotion && textWidth > 0;

  useEffect(() => {
    let foreground = AppState.currentState === "active";
    const page =
      Platform.OS === "web" && typeof document !== "undefined"
        ? document
        : null;
    const stop = () => {
      cancelAnimation(progress);
      progress.value = 0;
    };
    const sync = () => {
      stop();
      if (!motionEnabled || !foreground || page?.visibilityState === "hidden") {
        return;
      }
      progress.value = withRepeat(
        withSequence(
          withTiming(1, { duration: SWEEP_MS, easing: Easing.linear }),
          // Reset only while the highlight is fully outside the lettering.
          withDelay(PAUSE_MS, withTiming(0, { duration: 0 })),
        ),
        -1,
        false,
      );
    };

    sync();
    const subscription = AppState.addEventListener("change", (state) => {
      foreground = state === "active";
      sync();
    });
    page?.addEventListener("visibilitychange", sync);
    return () => {
      subscription.remove();
      page?.removeEventListener("visibilitychange", sync);
      stop();
    };
  }, [motionEnabled, progress]);

  return (
    <View pointerEvents="none" style={styles.container}>
      <Text
        testID="home-website-watermark"
        onLayout={(event) => {
          const width = event.nativeEvent.layout.width;
          if (width > 0 && Math.abs(width - textWidth) > 0.5)
            setTextWidth(width);
        }}
        style={styles.text}
      >
        {WEBSITE}
      </Text>
      {motionEnabled && (
        <View
          pointerEvents="none"
          aria-hidden
          accessible={false}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={StyleSheet.absoluteFill}
        >
          {SHINE_BANDS.map((band) => (
            <ShineBand
              key={band.fraction}
              progress={progress}
              textWidth={textWidth}
              {...band}
            />
          ))}
        </View>
      )}
    </View>
  );
}

function ShineBand({
  progress,
  textWidth,
  fraction,
  opacity,
}: {
  progress: SharedValue<number>;
  textWidth: number;
  fraction: number;
  opacity: number;
}) {
  const sweepWidth = Math.min(60, Math.max(20, textWidth * 0.4));
  const bandWidth = sweepWidth * fraction;
  const bandStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateX:
          -sweepWidth / 2 +
          progress.value * (textWidth + sweepWidth) -
          bandWidth / 2,
      },
    ],
  }));
  const textStyle = useAnimatedStyle(() => ({
    // Counter-translation keeps this copy exactly over the original glyphs.
    transform: [
      {
        translateX:
          sweepWidth / 2 -
          progress.value * (textWidth + sweepWidth) +
          bandWidth / 2,
      },
    ],
  }));

  return (
    <Animated.View
      style={[styles.band, { width: bandWidth, opacity }, bandStyle]}
    >
      <Animated.Text
        aria-hidden
        accessible={false}
        style={[styles.text, styles.highlight, { width: textWidth }, textStyle]}
      >
        {WEBSITE}
      </Animated.Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: { maxWidth: "100%", overflow: "hidden" },
  text: {
    fontSize: 12,
    lineHeight: 18,
    fontWeight: "500",
    letterSpacing: 1.4,
    color: ZAYMAX_DESIGN.colors.gold,
  },
  band: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    overflow: "hidden",
  },
  highlight: { color: "#FFEDC0" },
});
