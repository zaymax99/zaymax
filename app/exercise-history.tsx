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
  type WorkoutEffort,
  type WorkoutHistoryExercise,
} from "@/lib/workouts";
import { useColors } from "@/hooks/use-colors";
import { hapticTap } from "@/lib/haptics";
import { useLanguage, type AppLanguage } from "@/lib/i18n";

const PROGRESS_GOLD = ZAYMAX_DESIGN.colors.gold;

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
  const router = useRouter();
  const params = useLocalSearchParams<{
    exerciseId?: string | string[];
    name?: string | string[];
  }>();
  // Repeated query parameters (including links opened outside the app) are
  // arrays at runtime. Normalize before matching or rendering the exercise.
  const exerciseId = Array.isArray(params.exerciseId)
    ? params.exerciseId[0]
    : params.exerciseId;
  const name = Array.isArray(params.name) ? params.name[0] : params.name;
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
              exercise.exerciseId === exerciseId ||
              exercise.name.trim().toLocaleLowerCase("de-DE") ===
                normalizedName,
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
      setSessions(entries);
      setWeightUnit(settings.weightUnit);
    } finally {
      // Replacement also invalidates cached history when the read rejects.
      clearReplacedHistory();
    }
  }, [exerciseId, name]);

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
    () => sessions.filter((session) => !session.exercise.skipped),
    [sessions],
  );
  const chartSessions = performedSessions.slice(0, 8);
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

  return (
    <ScreenContainer className="px-5" containerClassName="bg-background">
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 38 }}
      >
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
                style={{ ...ZAYMAX_DESIGN.typography.eyebrow, flexShrink: 1 }}
              >
                {t("ÜBUNGSFORTSCHRITT", "EXERCISE PROGRESS")}
              </Text>
            </View>
            <Text
              className="mt-1 text-foreground"
              style={ZAYMAX_DESIGN.typography.pageTitle}
            >
              {name}
            </Text>
          </View>
        </View>

        <View className="flex-row flex-wrap gap-2">
          <StatCard
            label={t("Bestes Gewicht", "Best weight")}
            value={
              stats.bestWeightKg
                ? displayWeight(stats.bestWeightKg, weightUnit)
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
                ? displayWeight(stats.totalVolumeKg, weightUnit)
                : `0 ${weightUnit}`
            }
            colors={colors}
          />
        </View>

        <View
          className="mt-4 bg-surface"
          style={{
            position: "relative",
            overflow: "hidden",
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: colors.border,
            borderRadius: ZAYMAX_DESIGN.radius.card,
            borderCurve: "continuous",
            backgroundColor: "transparent",
            padding: ZAYMAX_DESIGN.spacing.card,
            ...ZAYMAX_DESIGN.shadow,
          }}
        >
          <GlassMaterial intensity={26} />
          <Text className="text-muted" style={ZAYMAX_DESIGN.typography.eyebrow}>
            {t("ENTWICKLUNG", "DEVELOPMENT")}
          </Text>
          <Text
            className="mt-2 text-foreground"
            style={ZAYMAX_DESIGN.typography.sectionTitle}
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
            className="mt-2 text-muted"
            style={ZAYMAX_DESIGN.typography.caption}
          >
            {chartSessions.length === 0
              ? t("Noch keine Einheit", "No sessions yet", "Brak jednostek")
              : chartSessions.length === 1
                ? t("Die letzte Einheit", "Last session", "Ostatnia jednostka")
                : t(
                    `Die letzten ${chartSessions.length} Einheiten · älteste bis neueste`,
                    `Last ${chartSessions.length} sessions · oldest to newest`,
                    `${chartSessions.length <= 4 ? "Ostatnie" : "Ostatnich"} ${chartSessions.length} ${chartSessions.length <= 4 ? "jednostki" : "jednostek"} · od najstarszej do najnowszej`,
                  )}
          </Text>
        </View>

        <Text
          className="mt-8 text-foreground"
          style={ZAYMAX_DESIGN.typography.sectionTitle}
        >
          {t("Letzte Einheiten", "Recent sessions")}
        </Text>
        {sessions.length ? (
          sessions.map((session) => (
            <View
              key={session.id}
              className="mt-3 bg-surface p-4"
              style={{
                position: "relative",
                overflow: "hidden",
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: colors.border,
                borderRadius: ZAYMAX_DESIGN.radius.card,
                borderCurve: "continuous",
                backgroundColor: "transparent",
              }}
            >
              <GlassMaterial intensity={22} />
              <View
                className="flex-row items-start justify-between"
                style={{ flexWrap: "wrap", columnGap: 8, rowGap: 6 }}
              >
                <View style={{ flexBasis: 160, flexGrow: 1, flexShrink: 1 }}>
                  <Text
                    testID="exercise-session-date"
                    className="text-foreground"
                    style={{ fontSize: 18, lineHeight: 25, fontWeight: "600" }}
                  >
                    {formatDateTime(session.completedAt, locale)}
                  </Text>
                  <Text
                    className="mt-1 text-muted"
                    style={ZAYMAX_DESIGN.typography.caption}
                  >
                    {session.effort
                      ? `${t("Gefühl", "Feeling")} · ${effortLabel(session.effort, language)}`
                      : t("Gefühl nicht erfasst", "Feeling not recorded")}
                  </Text>
                </View>
                <Text
                  className="text-muted"
                  style={{
                    ...ZAYMAX_DESIGN.typography.caption,
                    flexShrink: 1,
                    maxWidth: "100%",
                    paddingTop: 3,
                  }}
                >
                  {session.exercise.skipped
                    ? t("Übersprungen", "Skipped", "Pominięto")
                    : `${session.exercise.sets.length} ${
                        session.exercise.sets.length === 1
                          ? t("Satz", "set", "seria")
                          : t("Sätze", "sets", "serie")
                      }`}
                </Text>
              </View>
              <View
                className="mt-3 gap-2"
                style={{
                  display: session.exercise.skipped ? "none" : "flex",
                }}
              >
                {session.exercise.sets.map((set) => (
                  <View
                    key={set.setNumber}
                    className="flex-row items-center justify-between border-t border-border pt-2"
                  >
                    <Text
                      className="text-sm text-muted"
                      style={{ marginRight: 8 }}
                    >
                      {t("Satz", "Set")} {set.setNumber}
                    </Text>
                    <View
                      style={{ alignItems: "flex-end", flex: 1, minWidth: 0 }}
                    >
                      <Text
                        className="text-sm font-bold text-foreground"
                        style={{ textAlign: "right" }}
                      >
                        {set.reps} {t("Wdh.", "reps")} ·{" "}
                        {set.weightKg
                          ? displayWeight(set.weightKg, weightUnit)
                          : t("ohne Gewicht", "no weight")}
                      </Text>
                      {set.repsPersonalBest || set.weightPersonalBest ? (
                        <Text
                          style={{
                            marginTop: 3,
                            color: PROGRESS_GOLD,
                            fontSize: 11,
                            lineHeight: 16,
                            fontWeight: "600",
                            textAlign: "right",
                          }}
                        >
                          {t("PERSÖNLICHE BESTLEISTUNG", "PERSONAL BEST")}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                ))}
              </View>
            </View>
          ))
        ) : (
          <View
            className="mt-3 border border-border"
            style={{
              borderRadius: ZAYMAX_DESIGN.radius.card,
              borderCurve: "continuous",
              backgroundColor: ZAYMAX_DESIGN.colors.surfaceSoft,
              padding: ZAYMAX_DESIGN.spacing.card,
            }}
          >
            <Text className="font-semibold text-foreground">
              {t("Noch keine Daten", "No data yet")}
            </Text>
            <Text className="mt-2 text-sm leading-5 text-muted">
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
        borderRadius: ZAYMAX_DESIGN.radius.nested,
        borderCurve: "continuous",
        backgroundColor: ZAYMAX_DESIGN.colors.surfaceSoft,
        padding: 14,
      }}
    >
      <Text
        style={{
          fontSize: 13,
          fontWeight: "500",
          lineHeight: 19,
          color: colors.muted,
        }}
      >
        {label}
      </Text>
      <Text
        style={{
          marginTop: 7,
          fontSize: 20,
          lineHeight: 27,
          fontWeight: "600",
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
  const points = values
    .map(
      (value, index) =>
        `${horizontalPadding + index * step},${height - verticalPadding - (value / max) * (height - verticalPadding * 2)}`,
    )
    .join(" ");

  return (
    <View style={{ marginTop: 14, height: 126, overflow: "hidden" }}>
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
