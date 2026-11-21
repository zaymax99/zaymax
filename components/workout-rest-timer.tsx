import { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";

import { LiquidGlassSurface } from "@/components/liquid-glass-surface";
import { GoldAccent } from "@/components/gold-accent";
import { MotionPressable } from "@/components/motion-pressable";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { popIn } from "@/components/motion-presets";
import { ZAYMAX_DESIGN } from "@/constants/zaymax-design";
import { useColors } from "@/hooks/use-colors";
import { useGlassPreferences } from "@/lib/glass-preferences";
import { useLanguage } from "@/lib/i18n";

type WorkoutRestTimerProps = {
  time: string;
  running: boolean;
  disabled: boolean;
  extendDisabled?: boolean;
  /** Seconds left and the full pause length, for the depleting bar. */
  remainingSeconds?: number;
  totalSeconds?: number;
  onToggle: () => void;
  onReset: () => void;
  onExtend: () => void;
};

export function WorkoutRestTimer({
  time,
  running,
  disabled,
  extendDisabled = false,
  remainingSeconds = 0,
  totalSeconds = 0,
  onToggle,
  onReset,
  onExtend,
}: WorkoutRestTimerProps) {
  const colors = useColors("dark");
  const { t } = useLanguage();
  const { reduceMotion } = useGlassPreferences();
  const fraction =
    totalSeconds > 0 ? Math.max(0, Math.min(1, remainingSeconds / totalSeconds)) : 0;
  const fill = useSharedValue(fraction);
  const breathe = useSharedValue(1);
  useEffect(() => {
    // One-second linear steps make the bar drain continuously while running.
    fill.value =
      reduceMotion || !running
        ? withTiming(fraction, { duration: reduceMotion ? 0 : 180 })
        : withTiming(fraction, { duration: 1000, easing: Easing.linear });
  }, [fraction, running, reduceMotion, fill]);
  useEffect(() => {
    breathe.value =
      running && !reduceMotion
        ? withRepeat(
            withSequence(
              withTiming(0.35, { duration: 900 }),
              withTiming(1, { duration: 900 }),
            ),
            -1,
            false,
          )
        : withTiming(1, { duration: 120 });
  }, [running, reduceMotion, breathe]);
  const fillStyle = useAnimatedStyle(() => ({
    width: `${fill.value * 100}%`,
  }));
  const dotStyle = useAnimatedStyle(() => ({ opacity: breathe.value }));

  return (
    <LiquidGlassSurface radius={28} style={styles.surface}>
      <View style={styles.readout}>
        <View style={styles.labelRow}>
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={1.4}
            style={[styles.label, { color: colors.muted }]}
          >
            {t("Pausentimer", "Rest timer", "Timer przerwy")}
          </Text>
          {running ? (
            <Animated.View style={dotStyle}>
              <GoldAccent variant="dot" />
            </Animated.View>
          ) : null}
        </View>
        <Text
          accessibilityLabel={`${t("Pausentimer", "Rest timer", "Timer przerwy")} ${time}`}
          maxFontSizeMultiplier={1.4}
          style={[styles.time, { color: colors.foreground }]}
        >
          {time}
        </Text>
      </View>
      <View style={styles.controls}>
        <MotionPressable
          testID="rest-timer-add-30"
          accessibilityRole="button"
          accessibilityLabel={t(
            "Pause um 30 Sekunden verlängern",
            "Extend rest by 30 seconds",
            "Przedłuż przerwę o 30 sekund",
          )}
          accessibilityHint={t(
            "Eine pausierte Pause bleibt pausiert. Maximal 10 Minuten.",
            "A paused rest stays paused. Maximum 10 minutes.",
            "Wstrzymana przerwa pozostaje wstrzymana. Maksymalnie 10 minut.",
          )}
          accessibilityState={{ disabled: disabled || extendDisabled }}
          disabled={disabled || extendDisabled}
          onPress={onExtend}
          style={({ pressed }) => [
            styles.control,
            styles.secondary,
            { opacity: disabled || extendDisabled ? 0.4 : pressed ? 0.7 : 1 },
          ]}
        >
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={1.25}
            style={[styles.extendLabel, { color: colors.foreground }]}
          >
            +30 s
          </Text>
        </MotionPressable>
        <MotionPressable
          accessibilityRole="button"
          accessibilityLabel={
            running
              ? t("Timer pausieren", "Pause timer", "Wstrzymaj minutnik")
              : t("Timer starten", "Start timer", "Uruchom minutnik")
          }
          disabled={disabled}
          accessibilityState={{ disabled }}
          onPress={onToggle}
          style={({ pressed }) => [
            styles.control,
            styles.primary,
            { opacity: disabled ? 0.4 : pressed ? 0.7 : 1 },
          ]}
        >
          <Animated.View
            key={running ? "pause" : "play"}
            entering={popIn(reduceMotion)}
          >
            <IconSymbol
              name={running ? "pause.fill" : "play.fill"}
              size={20}
              color={ZAYMAX_DESIGN.colors.onAction}
            />
          </Animated.View>
        </MotionPressable>
        <MotionPressable
          accessibilityRole="button"
          accessibilityLabel={t(
            "Timer zurücksetzen",
            "Reset timer",
            "Wyzeruj minutnik",
          )}
          disabled={disabled}
          accessibilityState={{ disabled }}
          onPress={onReset}
          style={({ pressed }) => [
            styles.control,
            styles.secondary,
            { opacity: disabled ? 0.4 : pressed ? 0.7 : 1 },
          ]}
        >
          <IconSymbol
            name="arrow.counterclockwise"
            size={20}
            color={colors.foreground}
          />
        </MotionPressable>
      </View>
      <View pointerEvents="none" style={styles.track}>
        <Animated.View
          testID="rest-timer-progress"
          style={[styles.trackFill, fillStyle]}
        />
      </View>
    </LiquidGlassSurface>
  );
}

const styles = StyleSheet.create({
  surface: {
    width: "100%",
    maxWidth: 500,
    alignSelf: "center",
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    minHeight: 72,
  },
  readout: { flexGrow: 1, flexShrink: 0, flexBasis: 104, minWidth: 104 },
  controls: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexShrink: 0,
  },
  labelRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  label: {
    ...ZAYMAX_DESIGN.typography.eyebrow,
    flexShrink: 1,
  },
  time: {
    fontSize: 26,
    lineHeight: 34,
    fontWeight: "600",
    letterSpacing: -0.4,
    fontVariant: ["tabular-nums"],
  },
  extendLabel: { fontSize: 12, lineHeight: 18, fontWeight: "600" },
  control: {
    width: 44,
    height: 44,
    flexShrink: 0,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  primary: { backgroundColor: ZAYMAX_DESIGN.colors.action },
  track: {
    position: "absolute",
    left: 18,
    right: 18,
    bottom: 0,
    height: 2,
    overflow: "hidden",
    borderRadius: 1,
  },
  trackFill: {
    height: "100%",
    borderRadius: 1,
    backgroundColor: ZAYMAX_DESIGN.colors.accent,
  },
  secondary: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: ZAYMAX_DESIGN.colors.borderStrong,
    backgroundColor: "rgba(255,255,255,0.06)",
  },
});
