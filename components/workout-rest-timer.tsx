import { StyleSheet, Text, View } from "react-native";

import { LiquidGlassSurface } from "@/components/liquid-glass-surface";
import { GoldAccent } from "@/components/gold-accent";
import { MotionPressable } from "@/components/motion-pressable";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { ZAYMAX_DESIGN } from "@/constants/zaymax-design";
import { useColors } from "@/hooks/use-colors";
import { useLanguage } from "@/lib/i18n";

type WorkoutRestTimerProps = {
  time: string;
  running: boolean;
  disabled: boolean;
  extendDisabled?: boolean;
  onToggle: () => void;
  onReset: () => void;
  onExtend: () => void;
};

export function WorkoutRestTimer({
  time,
  running,
  disabled,
  extendDisabled = false,
  onToggle,
  onReset,
  onExtend,
}: WorkoutRestTimerProps) {
  const colors = useColors("dark");
  const { t } = useLanguage();

  return (
    <LiquidGlassSurface radius={28} style={styles.surface}>
      <View style={styles.readout}>
        <View style={styles.labelRow}>
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={1.4}
            style={[styles.label, { color: colors.muted }]}
          >
            {t("PAUSENTIMER", "REST TIMER", "TIMER PRZERWY")}
          </Text>
          {running ? <GoldAccent variant="dot" /> : null}
        </View>
        <Text
          accessibilityLabel={`${t("PAUSENTIMER", "REST TIMER", "TIMER PRZERWY")} ${time}`}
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
          <IconSymbol
            name={running ? "pause.fill" : "play.fill"}
            size={20}
            color={ZAYMAX_DESIGN.colors.background}
          />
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
  secondary: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: ZAYMAX_DESIGN.colors.borderStrong,
    backgroundColor: "rgba(255,255,255,0.06)",
  },
});
