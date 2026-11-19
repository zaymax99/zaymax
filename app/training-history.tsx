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

import { GlassMaterial } from "@/components/glass-material";
import { GlassButton } from "@/components/glass-button";
import { GoldAccent } from "@/components/gold-accent";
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
} from "@/lib/workouts";
import { useColors } from "@/hooks/use-colors";
import { hapticTap } from "@/lib/haptics";
import { useLanguage, type AppLanguage } from "@/lib/i18n";
import { useGlassPreferences } from "@/lib/glass-preferences";
import { formatWorkoutDuration } from "@/lib/workout-duration";
import { formatHistoryVolume, withHistorySummary } from "@/lib/workout-history";

const PROGRESS_GOLD = ZAYMAX_DESIGN.colors.gold;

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
      totalVolumeKg: history.reduce(
        (sum, entry) => sum + (entry.totalVolumeKg ?? 0),
        0,
      ),
      personalBests: history.reduce(
        (sum, entry) => sum + (entry.personalBestCount ?? 0),
        0,
      ),
    }),
    [history],
  );

  return (
    <ScreenContainer className="px-5" containerClassName="bg-background">
      <FlatList
        data={history}
        keyExtractor={(item) => item.id}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 36, flexGrow: 1 }}
        ListHeaderComponent={
          <View>
            <View className="flex-row items-center pt-3 pb-7">
              <GlassButton
                accessibilityRole="button"
                accessibilityLabel={t("Zurück", "Back")}
                onPress={() => {
                  hapticTap();
                  router.back();
                }}
                style={{ marginRight: 8 }}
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
              <View className="flex-1">
                <View
                  style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
                >
                  <GoldAccent />
                  <Text
                    className="text-muted"
                    style={{
                      ...ZAYMAX_DESIGN.typography.eyebrow,
                      flexShrink: 1,
                    }}
                  >
                    {t("DEINE LEISTUNG", "YOUR PERFORMANCE")}
                  </Text>
                </View>
                <Text
                  className="mt-1 text-foreground"
                  style={ZAYMAX_DESIGN.typography.pageTitle}
                >
                  {t("Historie", "History")}
                </Text>
                <Text
                  className="mt-2 text-muted"
                  style={ZAYMAX_DESIGN.typography.body}
                >
                  {t(
                    "Deine Entwicklung auf einen Blick.",
                    "Your development at a glance.",
                  )}
                </Text>
              </View>
              <IconSymbol
                name="book.closed.fill"
                size={24}
                color={colors.primary}
              />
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
            {history.length ? (
              <Text
                className="mt-8 mb-3 text-foreground"
                style={ZAYMAX_DESIGN.typography.sectionTitle}
              >
                {t("Letzte Trainings", "Recent workouts")}
              </Text>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          <Animated.View
            entering={reduceMotion ? undefined : FadeIn.duration(300)}
            className="bg-surface/80"
            style={{
              flex: 1,
              alignItems: "center",
              justifyContent: "center",
              padding: 28,
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: colors.border,
              borderRadius: ZAYMAX_DESIGN.radius.card,
              borderCurve: "continuous",
            }}
          >
            <View className="h-14 w-14 items-center justify-center rounded-full bg-background">
              <IconSymbol
                name="book.closed.fill"
                size={26}
                color={colors.foreground}
              />
            </View>
            <Text className="mt-4 text-center text-lg font-semibold text-foreground">
              {t("Noch keine Einträge", "No entries yet")}
            </Text>
            <Text className="mt-2 text-center leading-5 text-muted">
              {t(
                "Beende ein Training, um deine Sätze, Wiederholungen und Gewichte hier zu sehen.",
                "Finish a workout to see your sets, repetitions and weights here.",
              )}
            </Text>
          </Animated.View>
        }
        renderItem={({ item, index }) => (
          <HistoryCard
            entry={item}
            index={index}
            unit={weightUnit}
            locale={locale}
            colors={colors}
            onOpenExercise={(exerciseId, name) =>
              router.push({
                pathname: "/exercise-history",
                params: { exerciseId, name },
              } as unknown as Href)
            }
          />
        )}
      />
    </ScreenContainer>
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
  const { locale, t } = useLanguage();
  const { reduceMotion } = useGlassPreferences();
  const recent = history.slice(0, 7).reverse();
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
  const points = values
    .map(
      (value, index) =>
        `${horizontalPadding + index * step},${height - verticalPadding - (value / max) * (height - verticalPadding * 2)}`,
    )
    .join(" ");

  return (
    <Animated.View
      entering={
        reduceMotion
          ? undefined
          : FadeIn.duration(ZAYMAX_DESIGN.motion.standard)
      }
      style={{
        position: "relative",
        overflow: "hidden",
        borderRadius: ZAYMAX_DESIGN.radius.hero,
        borderCurve: "continuous",
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.border,
        backgroundColor: "transparent",
        padding: 18,
        ...ZAYMAX_DESIGN.shadow,
      }}
    >
      <GlassMaterial raised intensity={28} radius={ZAYMAX_DESIGN.radius.hero} />
      <Text className="text-muted" style={ZAYMAX_DESIGN.typography.eyebrow}>
        {t("ÜBERSICHT", "OVERVIEW")}
      </Text>
      <View className="mt-4 flex-row flex-wrap gap-2">
        <HistoryMetric
          label={t("Trainings", "Workouts")}
          value={String(history.length)}
          colors={colors}
        />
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
          accent
        />
      </View>
      <View
        style={{
          marginTop: 17,
          height: 92,
          borderRadius: ZAYMAX_DESIGN.radius.nested,
          borderCurve: "continuous",
          backgroundColor: ZAYMAX_DESIGN.colors.surfaceSoft,
          overflow: "hidden",
          paddingHorizontal: 6,
        }}
      >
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
              strokeWidth="2.5"
              strokeOpacity={0.45}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ) : null}
          {values.map((value, index) => {
            const x = horizontalPadding + index * step;
            const y =
              height -
              verticalPadding -
              (value / max) * (height - verticalPadding * 2);
            return (
              <Circle
                key={`${value}-${index}`}
                cx={x}
                cy={y}
                r={index === values.length - 1 ? 4.5 : 3}
                fill={
                  index === values.length - 1 ? colors.foreground : colors.muted
                }
                fillOpacity={index === values.length - 1 ? 1 : 0.55}
              />
            );
          })}
        </Svg>
      </View>
      <Text
        className="mt-3 text-muted"
        style={ZAYMAX_DESIGN.typography.caption}
      >
        {t(
          "Volumen der letzten sieben Trainings",
          "Volume across your last seven workouts",
        )}
      </Text>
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
        flexBasis: 110 * Math.max(1, fontScale),
        flexGrow: 1,
        minWidth: 0,
        maxWidth: "100%",
        minHeight: 62,
        justifyContent: "center",
        borderRadius: ZAYMAX_DESIGN.radius.nested,
        borderCurve: "continuous",
        backgroundColor: ZAYMAX_DESIGN.colors.surfaceSoft,
        paddingHorizontal: 10,
        paddingVertical: 10,
      }}
    >
      <Text
        style={{
          color: colors.muted,
          fontSize: 13,
          fontWeight: "500",
          lineHeight: 19,
        }}
      >
        {label}
      </Text>
      <View
        style={{
          marginTop: 6,
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
        }}
      >
        <Text
          style={{
            color: colors.foreground,
            fontSize: 18,
            lineHeight: 24,
            fontWeight: "600",
            fontVariant: ["tabular-nums"],
            flexShrink: 1,
          }}
        >
          {value}
        </Text>
        {accent ? <GoldAccent variant="dot" /> : null}
      </View>
      {suffix ? (
        <Text
          style={{
            marginTop: 2,
            color: colors.muted,
            fontSize: 12,
            lineHeight: 17,
          }}
        >
          {suffix}
        </Text>
      ) : null}
    </View>
  );
}

function HistoryCard({
  entry,
  index,
  unit,
  locale,
  colors,
  onOpenExercise,
}: {
  entry: WorkoutHistoryEntry;
  index: number;
  unit: WeightUnit;
  locale: string;
  colors: any;
  onOpenExercise: (exerciseId: string, name: string) => void;
}) {
  const { language, t } = useLanguage();
  const { reduceMotion } = useGlassPreferences();
  const totalSets = entry.exercises.reduce(
    (sum, exercise) => sum + exercise.sets.length,
    0,
  );
  return (
    <Animated.View
      entering={
        reduceMotion
          ? undefined
          : FadeInDown.delay(Math.min(index * 35, 140)).duration(
              ZAYMAX_DESIGN.motion.standard,
            )
      }
      style={{
        marginBottom: 16,
        position: "relative",
        overflow: "hidden",
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.border,
        borderRadius: ZAYMAX_DESIGN.radius.card,
        borderCurve: "continuous",
        backgroundColor: "transparent",
        padding: 16,
      }}
    >
      <GlassMaterial intensity={24} />
      <View
        testID="history-session-header"
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          alignItems: "flex-start",
          columnGap: 12,
          rowGap: 8,
        }}
      >
        <View
          style={{ flexBasis: 180, flexGrow: 1, minWidth: 0, maxWidth: "100%" }}
        >
          <Text
            testID="history-workout-title"
            className="text-foreground"
            style={{
              ...ZAYMAX_DESIGN.typography.sectionTitle,
              fontSize: 22,
              lineHeight: 28,
            }}
          >
            {entry.workoutTitle}
          </Text>
          <Text
            testID="history-session-date"
            style={{
              marginTop: 6,
              color: colors.foreground,
              fontSize: 14,
              lineHeight: 20,
              fontWeight: "500",
            }}
          >
            {formatDateTime(entry.completedAt, locale)}
          </Text>
          {entry.effort ? (
            <Text
              className="mt-2 text-muted"
              style={ZAYMAX_DESIGN.typography.caption}
            >
              {t("Gefühl", "Feeling")} · {effortLabel(entry.effort, language)}
            </Text>
          ) : null}
        </View>
        <Text
          className="text-muted"
          style={{
            ...ZAYMAX_DESIGN.typography.caption,
            flexShrink: 1,
            maxWidth: "100%",
            paddingTop: 4,
          }}
        >
          {totalSets} {totalSets === 1 ? t("Satz", "set") : t("Sätze", "sets")}
        </Text>
      </View>
      {entry.durationSeconds ||
      entry.totalVolumeKg ||
      entry.improvementCount ||
      entry.personalBestCount ? (
        <View
          testID="history-session-details"
          style={{
            marginTop: 16,
            flexDirection: "row",
            flexWrap: "wrap",
            columnGap: 18,
            rowGap: 12,
          }}
        >
          <HistoryDetail
            label={t("Dauer", "Duration", "Czas")}
            value={
              entry.durationSeconds
                ? formatWorkoutDuration(entry.durationSeconds, language)
                : "—"
            }
            colors={colors}
          />
          <HistoryDetail
            label={t("Volumen", "Volume", "Objętość")}
            value={
              entry.totalVolumeKg
                ? displayWeight(entry.totalVolumeKg, unit)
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
        </View>
      ) : null}

      {entry.exercises.length ? (
        entry.exercises.map((exercise) => (
          <View
            key={exercise.exerciseId}
            className="mt-5 border-t border-border pt-4"
          >
            {exercise.skipped ? (
              <View>
                <Text className="font-bold text-foreground">
                  {exercise.name}
                </Text>
                <Text
                  className="mt-1 text-muted"
                  style={ZAYMAX_DESIGN.typography.caption}
                >
                  {t("Übersprungen", "Skipped", "Pominięto")}
                </Text>
              </View>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t(
                  `Fortschritt für ${exercise.name} öffnen`,
                  `Open progress for ${exercise.name}`,
                  `Otwórz postęp dla ćwiczenia ${exercise.name}`,
                )}
                onPress={() => {
                  hapticTap();
                  onOpenExercise(exercise.exerciseId, exercise.name);
                }}
                style={({ pressed }) => [
                  {
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    minHeight: 44,
                    opacity: pressed ? 0.55 : 1,
                  },
                ]}
              >
                <View style={{ flex: 1, minWidth: 0, marginRight: 8 }}>
                  <Text className="font-bold text-foreground">
                    {exercise.name}
                  </Text>
                  <Text
                    className="mt-1 text-muted"
                    style={ZAYMAX_DESIGN.typography.caption}
                  >
                    {t(
                      "Übungsfortschritt ansehen",
                      "View exercise progress",
                      "Zobacz postęp ćwiczenia",
                    )}
                  </Text>
                </View>
                <IconSymbol
                  name="chevron.right"
                  size={19}
                  color={colors.muted}
                />
              </Pressable>
            )}
            {exercise.skipped ? (
              <View
                style={{
                  marginTop: 12,
                  borderRadius: ZAYMAX_DESIGN.radius.nested,
                  borderCurve: "continuous",
                  borderWidth: StyleSheet.hairlineWidth,
                  borderColor: colors.border,
                  backgroundColor: ZAYMAX_DESIGN.colors.surfaceSoft,
                  padding: 13,
                }}
              >
                <Text className="text-center text-sm font-bold text-muted">
                  {t("Übersprungen", "Skipped", "Pominięto")}
                </Text>
              </View>
            ) : (
              <View className="mt-3 gap-2">
                {exercise.sets.map((set) => (
                  <View
                    key={`${exercise.exerciseId}-${set.setNumber}`}
                    className="flex-row items-start justify-between px-3 py-3"
                    style={{
                      borderRadius: ZAYMAX_DESIGN.radius.nested,
                      borderCurve: "continuous",
                      backgroundColor: ZAYMAX_DESIGN.colors.surfaceSoft,
                    }}
                  >
                    <Text
                      className="text-sm font-semibold text-muted"
                      style={{ marginRight: 8 }}
                    >
                      {t("Satz", "Set")} {set.setNumber}
                    </Text>
                    <View style={{ alignItems: "flex-end", flexShrink: 1 }}>
                      <Text className="text-right text-sm font-bold text-foreground">
                        {set.reps} {t("Wdh.", "reps")} ·{" "}
                        {set.weightKg
                          ? displayWeight(set.weightKg, unit)
                          : t("ohne Gewicht", "no weight")}
                      </Text>
                      {set.repsGain ||
                      set.weightGainKg ||
                      set.repsPersonalBest ||
                      set.weightPersonalBest ? (
                        <View
                          testID="history-set-achievements"
                          style={{
                            marginTop: 7,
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
                              value={`+${displayWeight(set.weightGainKg, unit)}`}
                            />
                          ) : null}
                          {set.repsPersonalBest || set.weightPersonalBest ? (
                            <Text
                              style={{
                                color: PROGRESS_GOLD,
                                fontSize: 11,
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
            )}
          </View>
        ))
      ) : (
        <Text className="mt-5 border-t border-border pt-4 text-sm text-muted">
          {t(
            "Bei diesem Training wurde kein Satz abgehakt.",
            "No set was completed in this workout.",
          )}
        </Text>
      )}
    </Animated.View>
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
      <Text
        style={{ ...ZAYMAX_DESIGN.typography.caption, color: colors.muted }}
      >
        {label}
      </Text>
      <Text
        style={{
          marginTop: 3,
          fontSize: 15,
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
      <IconSymbol name={icon} size={15} color={PROGRESS_GOLD} />
      <Text
        style={{
          marginLeft: 4,
          color: PROGRESS_GOLD,
          fontSize: 12,
          fontWeight: "600",
          flexShrink: 1,
        }}
      >
        {value}
      </Text>
    </View>
  );
}
