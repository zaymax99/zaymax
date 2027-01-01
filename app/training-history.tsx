import { useCallback, useMemo, useRef, useState } from "react";
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useFocusEffect, useRouter, type Href } from "expo-router";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import Svg, { Circle, Line, Polyline } from "react-native-svg";

import {
  ExerciseSparkline,
  exerciseTrendLabel,
} from "@/components/exercise-sparkline";
import { GlassButton } from "@/components/glass-button";
import { ScreenContainer } from "@/components/screen-container";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { ZAYMAX_DESIGN } from "@/constants/zaymax-design";
import {
  displayWeight,
  formatDateTime,
  getWorkoutDataGeneration,
  loadSettings,
  loadWorkoutHistory,
  type WeightUnit,
  type WorkoutHistoryEntry,
  type WorkoutHistoryExercise,
} from "@/lib/workouts";
import { useColors } from "@/hooks/use-colors";
import { hapticTap } from "@/lib/haptics";
import { useLanguage, usesDecimalComma, type AppLanguage } from "@/lib/i18n";
import { useGlassPreferences } from "@/lib/glass-preferences";
import { formatWorkoutDuration } from "@/lib/workout-duration";
import { buildExerciseProgressSeries } from "@/lib/exercise-progress";
import {
  formatHistoryVolume,
  withHistorySummary,
  hasPerformedStrength,
  hasPerformedWorkout,
} from "@/lib/workout-history";
import { monthlyProgress } from "@/lib/training-coach";
import { formatCardioValues } from "@/lib/cardio";

const { colors: palette, radius, typography, motion } = ZAYMAX_DESIGN;
const PROGRESS_GOLD = palette.accent;
/** Sessions shown on each exercise's mini curve. */
const SPARKLINE_SESSIONS = 8;

export default function TrainingHistoryScreen() {
  const colors = useColors("dark");
  const { locale, t } = useLanguage();
  const { reduceMotion } = useGlassPreferences();
  const router = useRouter();
  const [history, setHistory] = useState<WorkoutHistoryEntry[]>([]);
  const [weightUnit, setWeightUnit] = useState<WeightUnit>("kg");
  const refreshGeneration = useRef(0);
  const displayedDataGeneration = useRef(getWorkoutDataGeneration());

  const refresh = useCallback(async () => {
    const generation = ++refreshGeneration.current;
    const dataGeneration = getWorkoutDataGeneration();
    const clearReplacedHistory = () => {
      const currentDataGeneration = getWorkoutDataGeneration();
      if (
        generation !== refreshGeneration.current ||
        displayedDataGeneration.current === currentDataGeneration
      ) {
        return;
      }
      displayedDataGeneration.current = currentDataGeneration;
      setHistory([]);
      setWeightUnit("kg");
    };
    clearReplacedHistory();
    try {
      const [entries, settings] = await Promise.all([
        loadWorkoutHistory(),
        loadSettings(),
      ]);
      if (
        generation !== refreshGeneration.current ||
        dataGeneration !== getWorkoutDataGeneration()
      ) {
        return;
      }
      setHistory(entries.map(withHistorySummary));
      setWeightUnit(settings.weightUnit);
    } finally {
      // Replacement also invalidates cached history when the read rejects.
      clearReplacedHistory();
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refresh().catch(() => {
        // Same-generation history survives a temporary local-storage failure.
      });
      return () => {
        refreshGeneration.current += 1;
      };
    }, [refresh]),
  );

  const overview = useMemo(
    () => ({
      totalVolumeKg: history
        .filter(hasPerformedWorkout)
        .reduce((sum, entry) => sum + (entry.totalVolumeKg ?? 0), 0),
      personalBests: history
        .filter(hasPerformedWorkout)
        .reduce((sum, entry) => sum + (entry.personalBestCount ?? 0), 0),
    }),
    [history],
  );

  return (
    <ScreenContainer className="px-5" containerClassName="bg-background">
      <FlatList
        data={history}
        keyExtractor={(item) => item.id}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 40, flexGrow: 1 }}
        ListHeaderComponent={
          <View>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                paddingTop: 12,
                paddingBottom: 20,
              }}
            >
              <GlassButton
                accessibilityRole="button"
                accessibilityLabel={t("Zurück", "Back")}
                onPress={() => {
                  hapticTap();
                  router.back();
                }}
                surfaceStyle={{
                  width: 44,
                  height: 44,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <IconSymbol
                  name="chevron.right"
                  size={22}
                  color={colors.foreground}
                  style={{ transform: [{ rotate: "180deg" }] }}
                />
              </GlassButton>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text
                  accessibilityRole="header"
                  style={{ ...typography.pageTitle, color: colors.foreground }}
                >
                  {t("Historie", "History")}
                </Text>
                <Text
                  style={{
                    ...typography.caption,
                    color: colors.muted,
                    marginTop: 2,
                  }}
                >
                  {t(
                    "Deine Entwicklung auf einen Blick.",
                    "Your development at a glance.",
                  )}
                </Text>
              </View>
            </View>
            {history.length ? (
              <HistoryOverview
                history={history}
                totalVolumeKg={overview.totalVolumeKg}
                personalBests={overview.personalBests}
                unit={weightUnit}
                colors={colors}
              />
            ) : null}
            {history.length ? <MonthOverview history={history} /> : null}
            {history.length ? (
              <Text
                style={{
                  ...typography.sectionTitle,
                  color: colors.foreground,
                  marginTop: 28,
                  marginBottom: 10,
                }}
              >
                {t("Letzte Trainings", "Recent workouts")}
              </Text>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          <Animated.View
            entering={
              reduceMotion ? undefined : FadeIn.duration(motion.emphasis)
            }
            style={{
              flex: 1,
              alignItems: "center",
              justifyContent: "center",
              padding: 28,
              borderRadius: radius.hero,
              borderCurve: "continuous",
              backgroundColor: palette.surface,
            }}
          >
            <View
              style={{
                width: 56,
                height: 56,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: radius.round,
                backgroundColor: palette.accentSoft,
              }}
            >
              <IconSymbol
                name="book.closed.fill"
                size={24}
                color={palette.accent}
              />
            </View>
            <Text
              style={{
                ...typography.sectionTitle,
                color: colors.foreground,
                marginTop: 16,
                textAlign: "center",
              }}
            >
              {t("Noch keine Einträge", "No entries yet")}
            </Text>
            <Text
              style={{
                ...typography.body,
                color: colors.muted,
                marginTop: 6,
                textAlign: "center",
              }}
            >
              {t(
                "Beende ein Training, um deine Kraft- und Cardio-Einheiten hier zu sehen.",
                "Finish a workout to see your strength and cardio sessions here.",
                "Ukończ trening, aby zobaczyć tutaj ćwiczenia siłowe i cardio.",
              )}
            </Text>
          </Animated.View>
        }
        renderItem={({ item, index }) => (
          <HistoryCard
            entry={item}
            history={history}
            index={index}
            unit={weightUnit}
            locale={locale}
            colors={colors}
            onOpenExercise={(exerciseId, name, kind) =>
              router.push({
                pathname: "/exercise-history",
                params: {
                  exerciseId,
                  name,
                  ...(kind === "cardio" ? { kind } : {}),
                },
              } as unknown as Href)
            }
          />
        )}
      />
    </ScreenContainer>
  );
}

function MonthOverview({ history }: { history: WorkoutHistoryEntry[] }) {
  const { t } = useLanguage();
  const colors = useColors("dark");
  const month = monthlyProgress(history);
  return (
    <View
      style={{
        marginTop: 16,
        padding: 16,
        backgroundColor: ZAYMAX_DESIGN.colors.surface,
        borderRadius: ZAYMAX_DESIGN.radius.card,
        borderCurve: "continuous",
        gap: 12,
      }}
    >
      <Text
        style={{ color: colors.foreground, fontSize: 19, fontWeight: "600" }}
      >
        {t("Dieser Monat", "This month", "Ten miesiąc")}
      </Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
        {[
          {
            label: t("Trainings", "Workouts", "Treningi"),
            value: month.workouts,
          },
          { label: t("Sätze", "Sets", "Serie"), value: month.sets },
          {
            label: t("Trainingsminuten", "Workout minutes", "Minuty treningu"),
            value: month.minutes,
          },
          {
            label: t("Cardio-Minuten", "Cardio minutes", "Minuty cardio"),
            value: month.cardioMinutes,
          },
        ].map((item) => (
          <View key={item.label} style={{ flex: 1, minWidth: 120, gap: 4 }}>
            <Text style={{ color: colors.muted, fontSize: 13 }}>
              {item.label}
            </Text>
            <Text
              style={{
                color: colors.foreground,
                fontSize: 23,
                fontWeight: "600",
              }}
            >
              {item.value}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function HistoryOverview({
  history,
  totalVolumeKg,
  personalBests,
  unit,
  colors,
}: {
  history: WorkoutHistoryEntry[];
  totalVolumeKg: number;
  personalBests: number;
  unit: WeightUnit;
  colors: any;
}) {
  const { language, locale, t } = useLanguage();
  const { reduceMotion } = useGlassPreferences();
  const performed = history.filter(hasPerformedWorkout);
  const hasCardio = performed.some((entry) =>
    entry.exercises.some(
      (exercise) =>
        !exercise.skipped &&
        exercise.kind === "cardio" &&
        (exercise.cardio?.durationSeconds ?? 0) > 0,
    ),
  );
  const hasStrength = performed.some(hasPerformedStrength);
  const cardioDurationSeconds = history.reduce(
    (sum, entry) => sum + (entry.cardioDurationSeconds ?? 0),
    0,
  );
  const cardioDistanceKm = history.reduce(
    (sum, entry) => sum + (entry.cardioDistanceKm ?? 0),
    0,
  );
  const recent = performed.filter(hasPerformedStrength).slice(0, 7).reverse();
  const values = recent.map((entry) => entry.totalVolumeKg ?? 0);
  const max = Math.max(1, ...values);
  const width = 320;
  const height = 84;
  const horizontalPadding = 10;
  const verticalPadding = 12;
  const step =
    values.length > 1
      ? (width - horizontalPadding * 2) / (values.length - 1)
      : 0;
  const pointY = (value: number) =>
    height - verticalPadding - (value / max) * (height - verticalPadding * 2);
  const points = values
    .map(
      (value, index) => `${horizontalPadding + index * step},${pointY(value)}`,
    )
    .join(" ");

  return (
    <Animated.View
      entering={reduceMotion ? undefined : FadeIn.duration(motion.standard)}
      style={{
        borderRadius: radius.hero,
        borderCurve: "continuous",
        backgroundColor: palette.surface,
        padding: 20,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          columnGap: 12,
          rowGap: 14,
        }}
      >
        <HistoryMetric
          label={t("Trainings", "Workouts")}
          value={String(performed.length)}
          colors={colors}
        />
        {!hasCardio || hasStrength ? (
          <>
            <HistoryMetric
              label={t("Volumen", "Volume")}
              value={formatHistoryVolume(
                unit === "lbs" ? totalVolumeKg * 2.20462 : totalVolumeKg,
                locale,
              )}
              suffix={unit}
              colors={colors}
            />
            <HistoryMetric
              label={t("Bestleistungen", "Personal bests")}
              value={String(personalBests)}
              colors={colors}
              accent={personalBests > 0}
            />
          </>
        ) : null}
        {cardioDurationSeconds > 0 ? (
          <HistoryMetric
            label={t("Cardio-Zeit", "Cardio time", "Czas cardio")}
            value={formatWorkoutDuration(cardioDurationSeconds, language)}
            colors={colors}
          />
        ) : null}
        {cardioDistanceKm > 0 ? (
          <HistoryMetric
            label={t("Cardio-Distanz", "Cardio distance", "Dystans cardio")}
            value={new Intl.NumberFormat(locale, {
              maximumFractionDigits: 2,
            }).format(cardioDistanceKm)}
            suffix="km"
            colors={colors}
          />
        ) : null}
      </View>
      {hasStrength ? (
        <>
          <View style={{ marginTop: 18, height: 92, overflow: "hidden" }}>
            <Svg width="100%" height="92" viewBox={`0 0 ${width} 92`}>
              {[24, 56].map((y) => (
                <Line
                  key={y}
                  x1="0"
                  x2={width}
                  y1={y}
                  y2={y}
                  stroke={colors.border}
                  strokeWidth="1"
                />
              ))}
              {values.length > 1 ? (
                <Polyline
                  points={points}
                  fill="none"
                  stroke={colors.foreground}
                  strokeWidth="2"
                  strokeOpacity={0.4}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              ) : null}
              {values.map((value, index) => {
                const latest = index === values.length - 1;
                return (
                  <Circle
                    key={`${value}-${index}`}
                    cx={horizontalPadding + index * step}
                    cy={pointY(value)}
                    r={latest ? 4.5 : 3}
                    fill={latest ? colors.foreground : colors.muted}
                    fillOpacity={latest ? 1 : 0.55}
                  />
                );
              })}
            </Svg>
          </View>
          <Text
            style={{ ...typography.caption, color: colors.muted, marginTop: 8 }}
          >
            {hasCardio
              ? t(
                  "Volumen der letzten sieben Krafttrainings",
                  "Volume across your last seven strength workouts",
                  "Objętość ostatnich siedmiu treningów siłowych",
                )
              : t(
                  "Volumen der letzten sieben Trainings",
                  "Volume across your last seven workouts",
                )}
          </Text>
        </>
      ) : null}
    </Animated.View>
  );
}

function HistoryMetric({
  label,
  value,
  suffix,
  colors,
  accent = false,
}: {
  label: string;
  value: string;
  suffix?: string;
  colors: any;
  accent?: boolean;
}) {
  const { fontScale } = useWindowDimensions();
  return (
    <View
      testID="history-overview-metric"
      style={{
        // Three numbers share one line; with large text each takes a row.
        flexBasis: fontScale > 1.3 ? 110 * fontScale : 80,
        flexGrow: 1,
        minWidth: 0,
        maxWidth: "100%",
      }}
    >
      <Text style={{ ...typography.caption, color: colors.muted }}>
        {label}
      </Text>
      <Text
        style={{
          marginTop: 2,
          fontSize: 26,
          lineHeight: 32,
          fontWeight: "600",
          letterSpacing: -0.5,
          fontVariant: ["tabular-nums"],
          color: accent ? PROGRESS_GOLD : colors.foreground,
        }}
      >
        {value}
        {suffix ? (
          <Text
            style={{
              ...typography.caption,
              color: colors.muted,
              letterSpacing: 0,
            }}
          >
            {` ${suffix}`}
          </Text>
        ) : null}
      </Text>
    </View>
  );
}

function HistoryCard({
  entry,
  history,
  index,
  unit,
  locale,
  colors,
  onOpenExercise,
}: {
  entry: WorkoutHistoryEntry;
  history: readonly WorkoutHistoryEntry[];
  index: number;
  unit: WeightUnit;
  locale: string;
  colors: any;
  onOpenExercise: (
    exerciseId: string,
    name: string,
    kind?: "strength" | "cardio",
  ) => void;
}) {
  const { language, t } = useLanguage();
  const { reduceMotion } = useGlassPreferences();
  const totalSets = entry.exercises.reduce(
    (sum, exercise) =>
      sum +
      (exercise.kind === "cardio" || exercise.skipped
        ? 0
        : exercise.sets.length),
    0,
  );
  const hasCardio = entry.exercises.some(
    (exercise) => exercise.kind === "cardio",
  );
  const hasStrength = entry.exercises.some(
    (exercise) => exercise.kind !== "cardio",
  );
  return (
    <Animated.View
      entering={
        reduceMotion
          ? undefined
          : FadeInDown.delay(Math.min(index * 30, 120)).duration(
              motion.standard,
            )
      }
      style={{
        marginBottom: 12,
        borderRadius: radius.card,
        borderCurve: "continuous",
        backgroundColor: palette.surface,
        paddingHorizontal: 18,
        paddingTop: 18,
        paddingBottom: 8,
      }}
    >
      <View
        testID="history-session-header"
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          alignItems: "flex-start",
          columnGap: 12,
          rowGap: 4,
        }}
      >
        <View
          style={{ flexBasis: 180, flexGrow: 1, minWidth: 0, maxWidth: "100%" }}
        >
          <Text
            testID="history-workout-title"
            style={{ ...typography.sectionTitle, color: colors.foreground }}
          >
            {entry.workoutTitle}
          </Text>
          <Text
            testID="history-session-date"
            style={{ ...typography.caption, color: colors.muted, marginTop: 2 }}
          >
            {formatDateTime(entry.completedAt, locale)}
          </Text>
          {entry.effort ? (
            <Text
              style={{
                ...typography.caption,
                color: colors.muted,
                marginTop: 2,
              }}
            >
              {t("Gefühl", "Feeling")} · {effortLabel(entry.effort, language)}
            </Text>
          ) : null}
        </View>
        <Text
          style={{
            ...typography.caption,
            color: colors.muted,
            flexShrink: 1,
            maxWidth: "100%",
            paddingTop: 3,
          }}
        >
          {hasCardio && !hasStrength
            ? "Cardio"
            : `${totalSets} ${totalSets === 1 ? t("Satz", "set", "seria") : t("Sätze", "sets", "serie")}`}
        </Text>
      </View>
      {entry.durationSeconds ||
      entry.totalVolumeKg ||
      entry.improvementCount ||
      entry.cardioDurationSeconds ||
      entry.personalBestCount ? (
        <View
          testID="history-session-details"
          style={{
            marginTop: 14,
            flexDirection: "row",
            flexWrap: "wrap",
            columnGap: 16,
            rowGap: 12,
          }}
        >
          <HistoryDetail
            label={
              hasCardio
                ? t("Trainingsdauer", "Workout duration", "Czas treningu")
                : t("Dauer", "Duration", "Czas")
            }
            value={
              entry.durationSeconds
                ? formatWorkoutDuration(entry.durationSeconds, language)
                : "—"
            }
            colors={colors}
          />
          {hasCardio && entry.cardioDurationSeconds ? (
            <HistoryDetail
              label={t("Cardio", "Cardio", "Cardio")}
              value={formatCardioValues(
                {
                  durationSeconds: entry.cardioDurationSeconds,
                  distanceKm: entry.cardioDistanceKm,
                },
                locale,
              )}
              colors={colors}
            />
          ) : null}
          {!hasCardio || hasStrength ? (
            <>
              <HistoryDetail
                label={t("Volumen", "Volume", "Objętość")}
                value={
                  entry.totalVolumeKg
                    ? displayWeight(
                        entry.totalVolumeKg,
                        unit,
                        usesDecimalComma(language),
                      )
                    : `0 ${unit}`
                }
                colors={colors}
              />
              <HistoryDetail
                label={t("gesteigert", "improved", "poprawiono")}
                value={String(entry.improvementCount ?? 0)}
                colors={colors}
              />
              <HistoryDetail
                label="PR"
                value={String(entry.personalBestCount ?? 0)}
                colors={colors}
                accent={!!entry.personalBestCount}
              />
            </>
          ) : null}
        </View>
      ) : null}

      <View style={{ marginTop: 12 }}>
        {entry.exercises.length ? (
          entry.exercises.map((exercise) => (
            <View
              key={exercise.exerciseId}
              style={{
                borderTopWidth: StyleSheet.hairlineWidth,
                borderTopColor: colors.border,
                paddingTop: 4,
                paddingBottom: 8,
              }}
            >
              {exercise.skipped ? (
                <View style={{ minHeight: 44, justifyContent: "center" }}>
                  <Text
                    style={{
                      ...typography.body,
                      fontWeight: "600",
                      color: colors.foreground,
                    }}
                  >
                    {exercise.name}
                  </Text>
                  <Text style={{ ...typography.caption, color: colors.muted }}>
                    {t("Übersprungen", "Skipped", "Pominięto")}
                  </Text>
                </View>
              ) : (
                <ExerciseRow
                  entry={entry}
                  history={history}
                  exercise={exercise}
                  unit={unit}
                  colors={colors}
                  onOpen={() => {
                    hapticTap();
                    onOpenExercise(
                      exercise.exerciseId,
                      exercise.name,
                      exercise.kind,
                    );
                  }}
                />
              )}
            </View>
          ))
        ) : (
          <Text
            style={{
              ...typography.caption,
              color: colors.muted,
              borderTopWidth: StyleSheet.hairlineWidth,
              borderTopColor: colors.border,
              paddingVertical: 12,
            }}
          >
            {t(
              "Bei diesem Training wurde keine Übung abgeschlossen.",
              "No exercise was completed in this workout.",
              "W tym treningu nie ukończono żadnego ćwiczenia.",
            )}
          </Text>
        )}
      </View>
    </Animated.View>
  );
}

function ExerciseRow({
  entry,
  history,
  exercise,
  unit,
  colors,
  onOpen,
}: {
  entry: WorkoutHistoryEntry;
  history: readonly WorkoutHistoryEntry[];
  exercise: WorkoutHistoryExercise;
  unit: WeightUnit;
  colors: any;
  onOpen: () => void;
}) {
  const { language, locale, t } = useLanguage();
  const decimalComma = usesDecimalComma(language);
  // Progress up to (and including) this session, so an older card shows the
  // curve as it looked on that day. Pure computation, no hooks: rows mount
  // and unmount with the virtualized list.
  const weights = buildExerciseProgressSeries(history, exercise, {
    untilEntryId: entry.id,
    limit: SPARKLINE_SESSIONS,
  }).map((point) => point.weightKg);
  const trend = exerciseTrendLabel(weights, unit, t, decimalComma);
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t(
          `Fortschritt für ${exercise.name} öffnen`,
          `Open progress for ${exercise.name}`,
          `Otwórz postęp dla ćwiczenia ${exercise.name}`,
        )}
        accessibilityValue={trend ? { text: trend } : undefined}
        onPress={onOpen}
        style={({ pressed }) => [
          {
            flexDirection: "row",
            alignItems: "center",
            minHeight: 52,
            gap: 12,
            opacity: pressed ? 0.6 : 1,
          },
        ]}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text
            style={{
              ...typography.body,
              fontWeight: "600",
              color: colors.foreground,
            }}
          >
            {exercise.name}
          </Text>
          <Text style={{ ...typography.caption, color: colors.muted }}>
            {exercise.kind === "cardio"
              ? exercise.cardio
                ? formatCardioValues(exercise.cardio, locale)
                : "Cardio"
              : (trend ??
                t(
                  "Übungsfortschritt ansehen",
                  "View exercise progress",
                  "Zobacz postęp ćwiczenia",
                ))}
          </Text>
        </View>
        {trend ? (
          <ExerciseSparkline
            testID="history-exercise-sparkline"
            values={weights}
            accessibilityLabel={trend}
          />
        ) : null}
        <IconSymbol name="chevron.right" size={17} color={colors.muted} />
      </Pressable>
      <View style={{ gap: 2 }}>
        {(exercise.kind === "cardio" ? [] : exercise.sets).map((set) => (
          <View
            key={`${exercise.exerciseId}-${set.setNumber}`}
            style={{
              flexDirection: "row",
              alignItems: "flex-start",
              justifyContent: "space-between",
              paddingVertical: 5,
            }}
          >
            <Text
              style={{
                ...typography.caption,
                color: colors.muted,
                marginRight: 8,
              }}
            >
              {t("Satz", "Set")} {set.setNumber}
            </Text>
            <View style={{ alignItems: "flex-end", flexShrink: 1 }}>
              <Text
                style={{
                  ...typography.caption,
                  fontWeight: "600",
                  fontVariant: ["tabular-nums"],
                  color: colors.foreground,
                  textAlign: "right",
                }}
              >
                {set.reps} {t("Wdh.", "reps")} ·{" "}
                {set.weightKg
                  ? displayWeight(set.weightKg, unit, decimalComma)
                  : t("ohne Gewicht", "no weight")}
              </Text>
              {set.repsGain ||
              set.weightGainKg ||
              set.repsPersonalBest ||
              set.weightPersonalBest ? (
                <View
                  testID="history-set-achievements"
                  style={{
                    marginTop: 3,
                    flexDirection: "row",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "flex-end",
                    maxWidth: "100%",
                    gap: 9,
                  }}
                >
                  {set.repsGain ? (
                    <HistoryProgressMark
                      icon="medal.fill"
                      value={`+${set.repsGain}`}
                    />
                  ) : null}
                  {set.weightGainKg ? (
                    <HistoryProgressMark
                      icon="dumbbell.fill"
                      value={`+${displayWeight(set.weightGainKg, unit, decimalComma)}`}
                    />
                  ) : null}
                  {set.repsPersonalBest || set.weightPersonalBest ? (
                    <Text
                      style={{
                        color: PROGRESS_GOLD,
                        fontSize: 11,
                        lineHeight: 16,
                        fontWeight: "700",
                      }}
                    >
                      PR
                    </Text>
                  ) : null}
                </View>
              ) : null}
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

function HistoryDetail({
  label,
  value,
  colors,
  accent = false,
}: {
  label: string;
  value: string;
  colors: any;
  accent?: boolean;
}) {
  const { fontScale } = useWindowDimensions();
  return (
    <View
      testID="history-detail-item"
      style={{
        flexBasis: 100 * Math.max(1, fontScale),
        flexGrow: 1,
        minWidth: 0,
        maxWidth: "100%",
      }}
    >
      <Text style={{ ...typography.caption, color: colors.muted }}>
        {label}
      </Text>
      <Text
        style={{
          marginTop: 2,
          fontSize: 16,
          lineHeight: 22,
          fontWeight: "600",
          fontVariant: ["tabular-nums"],
          color: accent ? PROGRESS_GOLD : colors.foreground,
        }}
      >
        {value}
      </Text>
    </View>
  );
}

function effortLabel(effort: "leicht" | "gut" | "hart", language: AppLanguage) {
  if (language === "de") {
    return { leicht: "Leicht", gut: "Gut", hart: "Hart" }[effort];
  }
  if (language === "pl") {
    return { leicht: "Lekko", gut: "Dobrze", hart: "Ciężko" }[effort];
  }
  return { leicht: "Easy", gut: "Good", hart: "Hard" }[effort];
}

function HistoryProgressMark({
  icon,
  value,
}: {
  icon: "medal.fill" | "dumbbell.fill";
  value: string;
}) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        maxWidth: "100%",
        flexShrink: 1,
      }}
    >
      <IconSymbol name={icon} size={14} color={PROGRESS_GOLD} />
      <Text
        style={{
          marginLeft: 4,
          color: PROGRESS_GOLD,
          fontSize: 12,
          lineHeight: 16,
          fontWeight: "600",
          flexShrink: 1,
        }}
      >
        {value}
      </Text>
    </View>
  );
}
