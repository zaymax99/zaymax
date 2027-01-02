import { Text, View } from "react-native";
import { CardioFields } from "./cardio-fields";
import { MotionPressable } from "./motion-pressable";
import { useColors } from "@/hooks/use-colors";
import { useLanguage } from "@/lib/i18n";
import { ZAYMAX_DESIGN } from "@/constants/zaymax-design";
import {
  elapsedCardioSeconds,
  formatCardioValues,
  validCardioValues,
} from "@/lib/cardio";
import { formatWorkoutClock } from "@/lib/workout-duration";
import type { ActiveCardioValue, CardioValues, Exercise } from "@/lib/workouts";

export function ActiveCardio({
  exercise,
  value,
  previous,
  smartProgression = false,
  now,
  disabled,
  onChange,
  onToggle,
  onComplete,
  onSkip,
  onInputFocusChange,
}: {
  exercise: Exercise;
  value: ActiveCardioValue;
  previous?: CardioValues;
  smartProgression?: boolean;
  now: number;
  disabled: boolean;
  onChange: (patch: Partial<CardioValues>) => void;
  onToggle: () => void;
  onComplete: () => void;
  onSkip: () => void;
  onInputFocusChange: (id: string, focused: boolean) => void;
}) {
  const { t, language } = useLanguage();
  const colors = useColors("dark");
  const locale =
    language === "de" ? "de-DE" : language === "pl" ? "pl-PL" : "en-US";
  const elapsed = elapsedCardioSeconds(value, now);
  const running = Boolean(value.startedAt && !value.completed);
  const goal = exercise.cardio;
  return (
    <View style={{ width: "100%", marginTop: 20 }} testID="active-cardio">
      <View
        style={{
          padding: 20,
          borderRadius: ZAYMAX_DESIGN.radius.hero,
          borderCurve: "continuous",
          backgroundColor: value.completed
            ? ZAYMAX_DESIGN.colors.successSoft
            : ZAYMAX_DESIGN.colors.surface,
        }}
      >
        <Text
          style={{ color: colors.muted, textAlign: "center", fontSize: 13 }}
        >
          {value.completed
            ? t("Cardio abgeschlossen", "Cardio completed", "Cardio ukończone")
            : running
              ? t("Zeit läuft", "Timer running", "Czas płynie")
              : t("Deine Cardio-Zeit", "Your cardio time", "Twój czas cardio")}
        </Text>
        <Text
          accessibilityLabel={t(
            `Cardio-Zeit ${formatWorkoutClock(elapsed)}`,
            `Cardio time ${formatWorkoutClock(elapsed)}`,
            `Czas cardio ${formatWorkoutClock(elapsed)}`,
          )}
          style={{
            fontSize: 54,
            lineHeight: 68,
            fontWeight: "600",
            color: colors.foreground,
            fontVariant: ["tabular-nums"],
            textAlign: "center",
            marginVertical: 6,
          }}
        >
          {formatWorkoutClock(elapsed)}
        </Text>
        {goal && (goal.durationSeconds > 0 || goal.distanceKm !== undefined) ? (
          <Text
            style={{
              color: smartProgression
                ? ZAYMAX_DESIGN.colors.accent
                : colors.muted,
              fontSize: 13,
              textAlign: "center",
            }}
          >
            {smartProgression
              ? "Smart Progression"
              : t("Ziel", "Target", "Cel")}{" "}
            · {formatCardioValues(goal, locale)}
          </Text>
        ) : null}
        <MotionPressable
          accessibilityRole="button"
          disabled={disabled || (!running && !validCardioValues(value))}
          onPress={onToggle}
          style={{
            marginTop: 18,
            minHeight: 50,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: ZAYMAX_DESIGN.colors.surfaceRaised,
            borderRadius: ZAYMAX_DESIGN.radius.round,
            borderCurve: "continuous",
            opacity:
              disabled || (!running && !validCardioValues(value)) ? 0.4 : 1,
          }}
        >
          <Text
            style={{
              color: colors.foreground,
              fontSize: 16,
              fontWeight: "600",
            }}
          >
            {running
              ? t("Pause", "Pause", "Pauza")
              : value.completed
                ? t("Weiter trainieren", "Continue cardio", "Kontynuuj cardio")
                : elapsed > 0
                  ? t("Fortsetzen", "Resume", "Wznów")
                  : t("Cardio starten", "Start cardio", "Rozpocznij cardio")}
          </Text>
        </MotionPressable>
        <CardioFields
          id={`active:${exercise.id}`}
          value={running ? { ...value, durationSeconds: elapsed } : value}
          onChange={onChange}
          disabled={disabled}
          durationDisabled={running}
          onInputFocusChange={onInputFocusChange}
        />
        <Text style={{ color: colors.muted, fontSize: 13, marginTop: 12 }}>
          {running
            ? t(
                "Der Timer läuft auch bei gesperrtem Bildschirm weiter.",
                "The timer keeps running when the screen is locked.",
                "Stoper działa również przy zablokowanym ekranie.",
              )
            : t(
                "Nutze den Timer oder übernimm die Dauer vom Gerät. Strecke, Tempo und Steigung sind optional.",
                "Use the timer or enter the time shown on your machine. Distance, speed and incline are optional.",
                "Użyj stopera lub wpisz czas z urządzenia. Dystans, prędkość i nachylenie są opcjonalne.",
              )}
        </Text>
        {previous ? (
          <Text style={{ color: colors.muted, fontSize: 13, marginTop: 14 }}>
            {t("Letztes Mal", "Last time", "Ostatnio")}:{" "}
            {formatCardioValues(previous, locale)}
          </Text>
        ) : null}
      </View>
      {!value.completed ? (
        <MotionPressable
          accessibilityRole="button"
          onPress={onComplete}
          disabled={disabled || elapsed <= 0 || !validCardioValues(value)}
          style={{
            minHeight: 56,
            marginTop: 18,
            alignItems: "center",
            justifyContent: "center",
            paddingHorizontal: 16,
            borderRadius: ZAYMAX_DESIGN.radius.round,
            borderCurve: "continuous",
            backgroundColor: ZAYMAX_DESIGN.colors.action,
            opacity:
              disabled || elapsed <= 0 || !validCardioValues(value) ? 0.4 : 1,
          }}
        >
          <Text
            style={{
              color: ZAYMAX_DESIGN.colors.onAction,
              fontSize: 16,
              fontWeight: "600",
            }}
          >
            {t("Cardio abschließen", "Complete cardio", "Ukończ cardio")}
          </Text>
        </MotionPressable>
      ) : null}
      <MotionPressable
        accessibilityRole="button"
        onPress={onSkip}
        disabled={disabled}
        style={{
          minHeight: 44,
          alignItems: "center",
          justifyContent: "center",
          marginTop: 8,
        }}
      >
        <Text style={{ color: colors.muted, fontSize: 14 }}>
          {t("Heute auslassen", "Skip today", "Pomiń dzisiaj")}
        </Text>
      </MotionPressable>
    </View>
  );
}
