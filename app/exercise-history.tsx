import { useCallback, useMemo, useRef, useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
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
  type WorkoutEffort,
  type WorkoutHistoryExercise,
} from "@/lib/workouts";
import { useColors } from "@/hooks/use-colors";
import { hapticTap } from "@/lib/haptics";
import { useLanguage, usesDecimalComma, type AppLanguage } from "@/lib/i18n";
import { describeExerciseTrend, topSetWeightKg } from "@/lib/exercise-progress";
import { formatCardioValues, isPerformedCardio } from "@/lib/cardio";
import { formatWorkoutDuration } from "@/lib/workout-duration";

const { colors: palette, radius, spacing, typography } = ZAYMAX_DESIGN;
const PROGRESS_GOLD = palette.accent;

type ExerciseSession = {
  id: string;
  completedAt: string;
  effort?: WorkoutEffort;
  durationSeconds?: number;
  exercise: WorkoutHistoryExercise;
  volumeKg: number;
  maxWeightKg: number;
  maxReps: number;
};

export default function ExerciseHistoryScreen() {
  const colors = useColors("dark");
  const { language, locale, t } = useLanguage();
  const decimalComma = usesDecimalComma(language);
  const router = useRouter();
  const params = useLocalSearchParams<{
    exerciseId?: string | string[];
    name?: string | string[];
    kind?: string | string[];
  }>();
  // Repeated query parameters (including links opened outside the app) are
  // arrays at runtime. Normalize before matching or rendering the exercise.
  const exerciseId = Array.isArray(params.exerciseId)
    ? params.exerciseId[0]
    : params.exerciseId;
  const name = Array.isArray(params.name) ? params.name[0] : params.name;
  const kindParam = Array.isArray(params.kind) ? params.kind[0] : params.kind;
  const requestedKind =
    kindParam === "cardio" || kindParam === "strength" ? kindParam : undefined;
  const [sessions, setSessions] = useState<ExerciseSession[]>([]);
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
      setSessions([]);
      setWeightUnit("kg");
    };
    clearReplacedHistory();
    try {
      const [history, settings] = await Promise.all([
        loadWorkoutHistory(),
        loadSettings(),
      ]);
      if (
        generation !== refreshGeneration.current ||
        dataGeneration !== getWorkoutDataGeneration()
      ) {
        return;
      }
      const normalizedName = (name ?? "").trim().toLocaleLowerCase("de-DE");
      const entries = history.flatMap((entry) =>
        entry.exercises
          .filter(
            (exercise) =>
              ((exerciseId !== undefined &&
                exercise.exerciseId === exerciseId) ||
                (normalizedName !== "" &&
                  exercise.name.trim().toLocaleLowerCase("de-DE") ===
                    normalizedName)) &&
              (requestedKind === undefined ||
                (exercise.kind ?? "strength") === requestedKind),
          )
          .map((exercise) => ({
            id: `${entry.id}-${exercise.exerciseId}`,
            completedAt: entry.completedAt,
            effort: entry.effort,
            durationSeconds: entry.durationSeconds,
            exercise,
            volumeKg: exercise.sets.reduce(
              (sum, set) => sum + set.reps * (set.weightKg ?? 0),
              0,
            ),
            maxWeightKg: Math.max(
              0,
              ...exercise.sets.map((set) => set.weightKg ?? 0),
            ),
            maxReps: Math.max(0, ...exercise.sets.map((set) => set.reps)),
          })),
      );
      // Old links have no kind. Use the latest matching exercise so a reused
      // name never blends strength repetitions with cardio measurements.
      const selectedKind =
        requestedKind ?? entries[0]?.exercise.kind ?? "strength";
      setSessions(
        entries.filter(
          (session) => (session.exercise.kind ?? "strength") === selectedKind,
        ),
      );
      setWeightUnit(settings.weightUnit);
    } finally {
      // Replacement also invalidates cached history when the read rejects.
      clearReplacedHistory();
    }
  }, [exerciseId, name, requestedKind]);

  useFocusEffect(
    useCallback(() => {
      void refresh().catch(() => {
        // Same-generation progress survives a temporary local-storage failure.
      });
      return () => {
        refreshGeneration.current += 1;
      };
    }, [refresh]),
  );

  const performedSessions = useMemo(
    () =>
      sessions.filter(
        (session) =>
          !session.exercise.skipped &&
          (session.exercise.kind !== "cardio" ||
            isPerformedCardio(session.exercise.cardio)),
      ),
    [sessions],
  );
  const chartSessions = performedSessions.slice(0, 8);
  const cardioView =
    requestedKind === "cardio" || sessions[0]?.exercise.kind === "cardio";
  const cardioDurationSeconds = performedSessions.reduce(
    (sum, session) => sum + (session.exercise.cardio?.durationSeconds ?? 0),
    0,
  );
  const cardioDistanceKm = performedSessions.reduce(
    (sum, session) => sum + (session.exercise.cardio?.distanceKm ?? 0),
    0,
  );
  const latestCardio = performedSessions.find(
    (session) => (session.exercise.cardio?.durationSeconds ?? 0) > 0,
  )?.exercise.cardio;
  const chartUsesVolume = chartSessions.some((session) => session.volumeKg > 0);

  const stats = useMemo(
    () => ({
      bestWeightKg: Math.max(
        0,
        ...performedSessions.map((session) => session.maxWeightKg),
      ),
      bestReps: Math.max(
        0,
        ...performedSessions.map((session) => session.maxReps),
      ),
      totalVolumeKg: performedSessions.reduce(
        (sum, session) => sum + session.volumeKg,
        0,
      ),
    }),
    [performedSessions],
  );

  // Working-weight curve (top set per session), oldest to newest.
  const progressWeights = useMemo(
    () =>
      performedSessions
        .slice(0, 8)
        .map((session) => topSetWeightKg(session.exercise))
        .filter((weight): weight is number => weight !== undefined)
        .reverse(),
    [performedSessions],
  );
  const trendLabel = exerciseTrendLabel(
    progressWeights,
    weightUnit,
    t,
    decimalComma,
  );
  const trendUp = (describeExerciseTrend(progressWeights)?.changeKg ?? 0) > 0;

  return (
    <ScreenContainer className="px-5" containerClassName="bg-background">
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 40 }}
      >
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
            <Text style={{ ...typography.caption, color: colors.muted }}>
              {t("Übungsfortschritt", "Exercise progress")}
            </Text>
            <Text
              accessibilityRole="header"
              style={{
                ...typography.pageTitle,
                color: colors.foreground,
                marginTop: 2,
              }}
            >
              {name}
            </Text>
          </View>
        </View>

        <View
          style={{
            borderRadius: radius.hero,
            borderCurve: "continuous",
            backgroundColor: palette.surface,
            padding: 20,
          }}
        >
          {!cardioView && trendLabel ? (
            <View
              testID="exercise-progress-trend"
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                marginBottom: 18,
              }}
            >
              <Text
                style={{
                  ...typography.body,
                  fontWeight: "600",
                  color: trendUp ? palette.accent : colors.foreground,
                  flex: 1,
                  minWidth: 0,
                }}
              >
                {trendLabel}
              </Text>
              <ExerciseSparkline
                testID="exercise-progress-sparkline"
                values={progressWeights}
                accessibilityLabel={trendLabel}
                width={84}
                height={30}
              />
            </View>
          ) : null}
          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              columnGap: 8,
              rowGap: 16,
            }}
          >
            {cardioView ? (
              <>
                <StatCard
                  label={t("Zuletzt", "Last session", "Ostatnia sesja")}
                  value={
                    latestCardio
                      ? formatCardioValues(latestCardio, locale)
                      : "—"
                  }
                  colors={colors}
                />
                <StatCard
                  label={t(
                    "Cardio-Zeit gesamt",
                    "Total cardio time",
                    "Łączny czas cardio",
                  )}
                  value={
                    cardioDurationSeconds > 0
                      ? formatWorkoutDuration(cardioDurationSeconds, language)
                      : "—"
                  }
                  colors={colors}
                />
                <StatCard
                  label={t("Einheiten", "Sessions", "Sesje")}
                  value={String(performedSessions.length)}
                  colors={colors}
                />
                {cardioDistanceKm > 0 ? (
                  <StatCard
                    label={t(
                      "Distanz gesamt",
                      "Total distance",
                      "Łączny dystans",
                    )}
                    value={`${new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(cardioDistanceKm)} km`}
                    colors={colors}
                  />
                ) : null}
              </>
            ) : (
              <>
                <StatCard
                  label={t("Bestes Gewicht", "Best weight")}
                  value={
                    stats.bestWeightKg
                      ? displayWeight(
                          stats.bestWeightKg,
                          weightUnit,
                          decimalComma,
                        )
                      : "—"
                  }
                  colors={colors}
                />
                <StatCard
                  label={t("Beste Wiederholungen", "Best repetitions")}
                  value={stats.bestReps ? String(stats.bestReps) : "—"}
                  colors={colors}
                />
                <StatCard
                  label={t("Einheiten", "Sessions")}
                  value={String(performedSessions.length)}
                  colors={colors}
                />
                <StatCard
                  label={t("Gesamtvolumen", "Total volume")}
                  value={
                    stats.totalVolumeKg
                      ? displayWeight(
                          stats.totalVolumeKg,
                          weightUnit,
                          decimalComma,
                        )
                      : `0 ${weightUnit}`
                  }
                  colors={colors}
                />
              </>
            )}
          </View>
        </View>

        {!cardioView ? (
          <View
            style={{
              marginTop: 12,
              borderRadius: radius.card,
              borderCurve: "continuous",
              backgroundColor: palette.surface,
              padding: spacing.card,
            }}
          >
            <Text
              style={{ ...typography.sectionTitle, color: colors.foreground }}
            >
              {chartUsesVolume
                ? t("Trainingsvolumen", "Training volume")
                : t("Wiederholungen", "Repetitions")}
            </Text>
            <ProgressChart
              sessions={chartSessions}
              useVolume={chartUsesVolume}
              colors={colors}
            />
            <Text
              testID="exercise-chart-caption"
              style={{
                ...typography.caption,
                color: colors.muted,
                marginTop: 6,
              }}
            >
              {chartSessions.length === 0
                ? t("Noch keine Einheit", "No sessions yet", "Brak jednostek")
                : chartSessions.length === 1
                  ? t(
                      "Die letzte Einheit",
                      "Last session",
                      "Ostatnia jednostka",
                    )
                  : t(
                      `Die letzten ${chartSessions.length} Einheiten · älteste bis neueste`,
                      `Last ${chartSessions.length} sessions · oldest to newest`,
                      `${chartSessions.length <= 4 ? "Ostatnie" : "Ostatnich"} ${chartSessions.length} ${chartSessions.length <= 4 ? "jednostki" : "jednostek"} · od najstarszej do najnowszej`,
                    )}
            </Text>
          </View>
        ) : null}

        <Text
          style={{
            ...typography.sectionTitle,
            color: colors.foreground,
            marginTop: 28,
            marginBottom: 10,
          }}
        >
          {t("Letzte Einheiten", "Recent sessions")}
        </Text>
        {sessions.length ? (
          sessions.map((session) => (
            <View
              key={session.id}
              style={{
                marginBottom: 10,
                borderRadius: radius.card,
                borderCurve: "continuous",
                backgroundColor: palette.surface,
                paddingHorizontal: 18,
                paddingVertical: 16,
              }}
            >
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "flex-start",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  columnGap: 8,
                  rowGap: 4,
                }}
              >
                <View style={{ flexBasis: 160, flexGrow: 1, flexShrink: 1 }}>
                  <Text
                    testID="exercise-session-date"
                    style={{
                      fontSize: 18,
                      lineHeight: 24,
                      fontWeight: "600",
                      color: colors.foreground,
                    }}
                  >
                    {formatDateTime(session.completedAt, locale)}
                  </Text>
                  <Text
                    style={{
                      ...typography.caption,
                      color: colors.muted,
                      marginTop: 2,
                    }}
                  >
                    {session.effort
                      ? `${t("Gefühl", "Feeling")} · ${effortLabel(session.effort, language)}`
                      : t("Gefühl nicht erfasst", "Feeling not recorded")}
                  </Text>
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
                  {session.exercise.skipped
                    ? t("Übersprungen", "Skipped", "Pominięto")
                    : session.exercise.kind === "cardio"
                      ? "Cardio"
                      : `${session.exercise.sets.length} ${
                          session.exercise.sets.length === 1
                            ? t("Satz", "set", "seria")
                            : t("Sätze", "sets", "serie")
                        }`}
                </Text>
              </View>
              {session.exercise.skipped ? null : session.exercise.kind ===
                "cardio" ? (
                <Text
                  testID="exercise-cardio-values"
                  style={{
                    ...typography.body,
                    fontWeight: "600",
                    color: colors.foreground,
                    marginTop: 10,
                  }}
                >
                  {session.exercise.cardio
                    ? formatCardioValues(session.exercise.cardio, locale)
                    : "—"}
                </Text>
              ) : (
                <View style={{ marginTop: 10 }}>
                  {session.exercise.sets.map((set) => (
                    <View
                      key={set.setNumber}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                        borderTopWidth: StyleSheet.hairlineWidth,
                        borderTopColor: colors.border,
                        paddingVertical: 8,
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
                      <View
                        style={{ alignItems: "flex-end", flex: 1, minWidth: 0 }}
                      >
                        <Text
                          style={{
                            ...typography.body,
                            fontWeight: "600",
                            fontVariant: ["tabular-nums"],
                            color: colors.foreground,
                            textAlign: "right",
                          }}
                        >
                          {set.reps} {t("Wdh.", "reps")} ·{" "}
                          {set.weightKg
                            ? displayWeight(
                                set.weightKg,
                                weightUnit,
                                decimalComma,
                              )
                            : t("ohne Gewicht", "no weight")}
                        </Text>
                        {set.repsPersonalBest || set.weightPersonalBest ? (
                          <Text
                            style={{
                              marginTop: 2,
                              color: PROGRESS_GOLD,
                              fontSize: 12,
                              lineHeight: 16,
                              fontWeight: "600",
                              textAlign: "right",
                            }}
                          >
                            {t("Persönliche Bestleistung", "Personal best")}
                          </Text>
                        ) : null}
                      </View>
                    </View>
                  ))}
                </View>
              )}
            </View>
          ))
        ) : (
          <View
            style={{
              borderRadius: radius.card,
              borderCurve: "continuous",
              backgroundColor: palette.surface,
              padding: spacing.card,
            }}
          >
            <Text
              style={{
                ...typography.body,
                fontWeight: "600",
                color: colors.foreground,
              }}
            >
              {t("Noch keine Daten", "No data yet")}
            </Text>
            <Text
              style={{ ...typography.body, color: colors.muted, marginTop: 4 }}
            >
              {t(
                "Schließe ein Training mit dieser Übung ab, um ihre Entwicklung zu sehen.",
                "Finish a workout with this exercise to see its development.",
              )}
            </Text>
          </View>
        )}
      </ScrollView>
    </ScreenContainer>
  );
}

function StatCard({
  label,
  value,
  colors,
}: {
  label: string;
  value: string;
  colors: any;
}) {
  const { fontScale } = useWindowDimensions();
  return (
    <View
      testID="exercise-overview-metric"
      style={{
        flexBasis: 132 * Math.max(1, fontScale),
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
          fontSize: 22,
          lineHeight: 28,
          fontWeight: "600",
          letterSpacing: -0.4,
          fontVariant: ["tabular-nums"],
          color: colors.foreground,
        }}
      >
        {value}
      </Text>
    </View>
  );
}

function ProgressChart({
  sessions,
  useVolume,
  colors,
}: {
  sessions: ExerciseSession[];
  useVolume: boolean;
  colors: any;
}) {
  const recent = [...sessions].reverse();
  const values = recent.map((session) =>
    useVolume
      ? session.volumeKg
      : session.exercise.sets.reduce((sum, set) => sum + set.reps, 0),
  );
  const max = Math.max(1, ...values);
  const width = 320;
  const height = 118;
  const horizontalPadding = 12;
  const verticalPadding = 16;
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
    <View style={{ marginTop: 12, height: 126, overflow: "hidden" }}>
      <Svg width="100%" height="126" viewBox={`0 0 ${width} 126`}>
        {[24, 59, 94].map((y) => (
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
  );
}

function effortLabel(effort: WorkoutEffort, language: AppLanguage) {
  if (language === "de") {
    return { leicht: "Leicht", gut: "Gut", hart: "Hart" }[effort];
  }
  if (language === "pl") {
    return { leicht: "Lekko", gut: "Dobrze", hart: "Ciężko" }[effort];
  }
  return { leicht: "Easy", gut: "Good", hart: "Hard" }[effort];
}
