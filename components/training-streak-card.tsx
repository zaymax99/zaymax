import { useState } from "react";
import { Text, View, useWindowDimensions } from "react-native";

import { GlassMaterial } from "@/components/glass-material";
import { MotionPressable } from "@/components/motion-pressable";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { ZAYMAX_DESIGN } from "@/constants/zaymax-design";
import { useColors } from "@/hooks/use-colors";
import { useLanguage } from "@/lib/i18n";
import type { TrainingStreak } from "@/lib/training-streaks";

export function TrainingStreakCard({
  streak,
  onChooseDays,
  compact = false,
}: {
  streak: TrainingStreak;
  onChooseDays?: () => void;
  compact?: boolean;
}) {
  const colors = useColors("dark");
  const { t, locale } = useLanguage();
  const { width, fontScale } = useWindowDimensions();
  const fullWidthCompactStatus = compact && (width - 40) / fontScale < 270;
  const [expanded, setExpanded] = useState(false);
  const showDetails = !compact || expanded;
  const status = !streak.startedOn
    ? t(
        "Wähle deine Trainingstage und starte deine Serie.",
        "Choose your training days to start your streak.",
        "Wybierz dni treningowe i rozpocznij serię.",
      )
    : streak.today === "completed"
      ? t("Heute geschafft", "Completed today", "Dziś zaliczone")
      : streak.today === "pending"
        ? t(
            "Heute noch offen · bis Mitternacht",
            "Due today · until midnight",
            "Dziś do zrobienia · do północy",
          )
        : t(
            "Heute kein geplanter Trainingstag",
            "No training scheduled today",
            "Dziś nie masz zaplanowanego treningu",
          );
  const compactStatus = (
    <Text
      testID="training-streak-compact-status"
      style={{
        ...ZAYMAX_DESIGN.typography.caption,
        color:
          streak.today === "completed"
            ? ZAYMAX_DESIGN.colors.success
            : colors.foreground,
        marginTop: 2,
        width: fullWidthCompactStatus ? "100%" : undefined,
      }}
    >
      {status}
    </Text>
  );
  return (
    <View
      testID="training-streak-card"
      style={{
        position: "relative",
        overflow: "hidden",
        padding: compact ? 10 : 18,
        paddingHorizontal: compact ? 12 : undefined,
        borderRadius: ZAYMAX_DESIGN.radius.card,
        borderCurve: "continuous",
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: "transparent",
      }}
    >
      <GlassMaterial intensity={25} />
      {compact ? (
        <View
          testID="training-streak-compact-summary"
          style={{
            flexDirection: "row",
            flexWrap: fullWidthCompactStatus ? "wrap" : "nowrap",
            alignItems: "center",
            columnGap: 8,
            rowGap: 2,
          }}
        >
          <View style={{ flex: 1, minWidth: 0 }}>
            <View
              testID="training-streak-compact-metrics"
              style={{
                flexDirection: "row",
                alignItems: "center",
                flexWrap: "wrap",
                columnGap: 8,
                rowGap: 2,
              }}
            >
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 6,
                  maxWidth: "100%",
                }}
              >
                <Text accessible={false} style={{ fontSize: 17 }}>
                  🔥
                </Text>
                <Text
                  style={{
                    ...ZAYMAX_DESIGN.typography.button,
                    color: colors.foreground,
                    flexShrink: 1,
                  }}
                >
                  {`${t("Serie", "Streak", "Seria")} · ${streak.current}`}
                </Text>
              </View>
              <Text
                style={{
                  ...ZAYMAX_DESIGN.typography.caption,
                  color: colors.muted,
                  flexShrink: 1,
                }}
              >
                {t("Beste Serie", "Best streak", "Najlepsza seria")} ·{" "}
                {streak.best}
              </Text>
            </View>
            {!fullWidthCompactStatus ? compactStatus : null}
          </View>
          <MotionPressable
            accessibilityRole="button"
            accessibilityLabel={t(
              "Trainingsserie erklären",
              "Explain training streak",
              "Wyjaśnij serię treningów",
            )}
            accessibilityState={{ expanded }}
            onPress={() => setExpanded((value) => !value)}
            style={{
              minWidth: 44,
              minHeight: 44,
              flexShrink: 0,
              justifyContent: "center",
              alignItems: "center",
            }}
          >
            <IconSymbol
              name={expanded ? "chevron.up" : "chevron.down"}
              size={17}
              color={colors.muted}
            />
          </MotionPressable>
          {fullWidthCompactStatus ? compactStatus : null}
        </View>
      ) : (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Text accessible={false} style={{ fontSize: 17 }}>
            🔥
          </Text>
          <Text
            style={{
              ...ZAYMAX_DESIGN.typography.sectionTitle,
              color: colors.foreground,
              flex: 1,
              minWidth: 0,
            }}
          >
            {t(
              "Deine Trainingsserie",
              "Your training streak",
              "Twoja seria treningów",
            )}
          </Text>
        </View>
      )}
      {!compact ? (
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            gap: 20,
            marginTop: 12,
          }}
        >
          <View style={{ minWidth: 90, flex: 1 }}>
            <Text
              style={{
                color: colors.foreground,
                fontSize: 30,
                fontWeight: "700",
                fontVariant: ["tabular-nums"],
              }}
            >
              {streak.current}
            </Text>
            <Text
              style={{
                ...ZAYMAX_DESIGN.typography.caption,
                color: colors.muted,
              }}
            >
              {t("Aktuell", "Current", "Obecnie")}
            </Text>
          </View>
          <View style={{ minWidth: 90, flex: 1 }}>
            <Text
              style={{
                color: colors.foreground,
                fontSize: 30,
                fontWeight: "700",
                fontVariant: ["tabular-nums"],
              }}
            >
              {streak.best}
            </Text>
            <Text
              style={{
                ...ZAYMAX_DESIGN.typography.caption,
                color: colors.muted,
              }}
            >
              {t("Beste Serie", "Best streak", "Najlepsza seria")}
            </Text>
          </View>
        </View>
      ) : null}
      {!compact ? (
        <Text
          style={{
            ...ZAYMAX_DESIGN.typography.caption,
            color:
              streak.today === "completed"
                ? ZAYMAX_DESIGN.colors.success
                : colors.foreground,
            marginTop: 12,
          }}
        >
          {status}
        </Text>
      ) : null}
      {showDetails ? (
        <Text
          testID="training-streak-next-day"
          style={{
            ...ZAYMAX_DESIGN.typography.caption,
            color: colors.foreground,
            marginTop: 8,
          }}
        >
          {streak.nextTrainingDate
            ? `${t("Nächster Trainingstag", "Next training day", "Następny dzień treningowy")}: ${new Intl.DateTimeFormat(
                locale,
                {
                  weekday: "long",
                  day: "numeric",
                  month: "short",
                },
              ).format(new Date(`${streak.nextTrainingDate}T12:00:00`))}`
            : t(
                "Kein weiterer Trainingstag geplant",
                "No upcoming training day scheduled",
                "Brak kolejnego zaplanowanego dnia treningowego",
              )}
        </Text>
      ) : null}
      {showDetails ? (
        <Text
          style={{
            ...ZAYMAX_DESIGN.typography.caption,
            color: colors.muted,
            marginTop: 6,
          }}
        >
          {t(
            "Ein abgeschlossenes Workout mit mindestens einem erledigten Satz zählt pro geplantem Trainingstag einmal. Ruhetage unterbrechen deine Serie nicht. Nach einem verpassten Trainingstag beginnt die aktuelle Serie am Folgetag bei null. Dein Bestwert bleibt erhalten.",
            "Finish a workout with at least one completed set to count once per scheduled training day. Rest days never break your streak. After a missed training day, the current streak resets the next day. Your best stays saved.",
            "Ukończ trening z co najmniej jedną wykonaną serią, aby zaliczyć zaplanowany dzień. Dni odpoczynku nie przerywają serii. Po opuszczonym dniu treningowym aktualna seria zeruje się następnego dnia. Najlepszy wynik zostaje.",
          )}
        </Text>
      ) : null}
      {showDetails && onChooseDays ? (
        <MotionPressable
          accessibilityRole="button"
          onPress={onChooseDays}
          style={{
            minHeight: 44,
            alignSelf: "flex-start",
            justifyContent: "center",
            marginTop: 4,
          }}
        >
          <Text
            style={{
              ...ZAYMAX_DESIGN.typography.button,
              color: colors.foreground,
            }}
          >
            {t(
              "Trainingstage wählen",
              "Choose training days",
              "Wybierz dni treningowe",
            )}
          </Text>
        </MotionPressable>
      ) : null}
    </View>
  );
}
