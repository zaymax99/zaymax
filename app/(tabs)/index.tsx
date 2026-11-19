import { useCallback, useMemo, useRef, useState } from "react";
import { ScrollView, Text, View, useWindowDimensions } from "react-native";
import { Alert } from "@/lib/app-alert";
import { useFocusEffect, useRouter, type Href } from "expo-router";
import Animated, { FadeInDown, Layout } from "react-native-reanimated";

import { GlassMaterial } from "@/components/glass-material";
import { GlassButton } from "@/components/glass-button";
import { GlassControlGroup } from "@/components/liquid-glass-surface";
import { MotionPressable as Pressable } from "@/components/motion-pressable";
import { ScreenContainer } from "@/components/screen-container";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { ZaymaxWordmark } from "@/components/zaymax-wordmark";
import { AppIconPicker } from "@/components/app-icon-picker";
import { WebsiteShimmer } from "@/components/website-shimmer";
import { TrainingStreak } from "@/components/training-streak";
import { ZAYMAX_DESIGN } from "@/constants/zaymax-design";
import { useLanguage, type AppLanguage } from "@/lib/i18n";
import { useGlassPreferences } from "@/lib/glass-preferences";
import { workoutCardSummary } from "@/lib/workout-card-summary";
import {
  duplicateWorkout,
  deleteWorkout,
  getWorkoutDataGeneration,
  loadActiveSession,
  loadWorkouts,
  runWorkoutDataTask,
  toggleWorkoutLock,
  type Workout,
} from "@/lib/workouts";
import { useColors } from "@/hooks/use-colors";
import { useCurrentHour } from "@/hooks/use-current-hour";
import {
  hapticAction,
  hapticSelection,
  hapticTap,
  hapticWarning,
} from "@/lib/haptics";

export default function HomeScreen() {
  const colors = useColors("dark");
  const router = useRouter();
  const { language, t } = useLanguage();
  const { reduceMotion } = useGlassPreferences();
  const currentHour = useCurrentHour();
  const { width, fontScale } = useWindowDimensions();
  // Each horizontal shortcut needs room for its labels plus both icons. Count
  // the real card gap and scale before keeping a pair on narrow screens.
  const stackQuickCards =
    (width - ZAYMAX_DESIGN.spacing.screen * 2 - 8) / fontScale < 320;
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [activeWorkoutId, setActiveWorkoutId] = useState<string | null>(null);
  const [iconPickerOpen, setIconPickerOpen] = useState(false);
  const [duplicatingWorkoutId, setDuplicatingWorkoutId] = useState<
    string | null
  >(null);
  const [workoutLoadFailed, setWorkoutLoadFailed] = useState(false);
  const refreshGeneration = useRef(0);
  const mutationBusy = useRef(false);
  const openingWorkout = useRef(false);
  const screenFocused = useRef(false);
  const displayedDataGeneration = useRef(getWorkoutDataGeneration());

  const refresh = useCallback(async () => {
    const generation = ++refreshGeneration.current;
    const dataGeneration = getWorkoutDataGeneration();
    let snapshot: [Workout[], Awaited<ReturnType<typeof loadActiveSession>>];
    try {
      snapshot = await runWorkoutDataTask(() =>
        Promise.all([loadWorkouts(), loadActiveSession()]),
      );
    } catch (error) {
      if (
        generation === refreshGeneration.current &&
        dataGeneration === getWorkoutDataGeneration() &&
        !mutationBusy.current
      )
        setWorkoutLoadFailed(true);
      throw error;
    }
    if (
      generation !== refreshGeneration.current ||
      dataGeneration !== getWorkoutDataGeneration() ||
      mutationBusy.current
    )
      return;
    const [all, activeSession] = snapshot;
    const validActiveId = all.some(
      (workout) => workout.id === activeSession?.workoutId,
    )
      ? (activeSession?.workoutId ?? null)
      : null;
    // A screen refresh must never delete a session based on an old snapshot.
    // The active-workout/startup lifecycle handles truly orphaned sessions.
    setWorkouts(all);
    setActiveWorkoutId(validActiveId);
    setWorkoutLoadFailed(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      screenFocused.current = true;
      openingWorkout.current = false;
      const currentDataGeneration = getWorkoutDataGeneration();
      if (displayedDataGeneration.current !== currentDataGeneration) {
        // A backup restore/reset makes the previous library invalid even while
        // the new asynchronous read is pending (or if that read fails).
        displayedDataGeneration.current = currentDataGeneration;
        setWorkouts([]);
        setActiveWorkoutId(null);
        setWorkoutLoadFailed(false);
      }
      void refresh().catch(() => {
        // Keep the last rendered list instead of producing an unhandled error.
      });
      return () => {
        screenFocused.current = false;
        refreshGeneration.current += 1;
      };
    }, [refresh]),
  );
  const completed = useMemo(
    () => workouts.filter((item) => item.completedAt).length,
    [workouts],
  );
  const nextWorkout = useMemo(
    () =>
      workouts.find((item) => item.id === activeWorkoutId) ??
      workouts.find((item) => !item.completedAt) ??
      workouts[0],
    [activeWorkoutId, workouts],
  );
  const greeting = useMemo(() => {
    if (currentHour < 12) return t("Guten Morgen", "Good morning");
    if (currentHour < 18) return t("Guten Tag", "Good afternoon");
    return t("Guten Abend", "Good evening");
  }, [currentHour, t]);

  async function toggleLock(workout: Workout) {
    if (mutationBusy.current) return;
    mutationBusy.current = true;
    const request = ++refreshGeneration.current;
    const expectedGeneration = getWorkoutDataGeneration();
    let missing = false;
    try {
      const result = await toggleWorkoutLock(workout.id, expectedGeneration);
      missing = result.status === "missing";
      if (
        result.status !== "updated" ||
        request !== refreshGeneration.current ||
        expectedGeneration !== getWorkoutDataGeneration()
      )
        return;
      setWorkouts(result.workouts);
      hapticSelection();
    } catch {
      if (
        request === refreshGeneration.current &&
        expectedGeneration === getWorkoutDataGeneration()
      )
        showWorkoutStorageError();
    } finally {
      mutationBusy.current = false;
      if (
        screenFocused.current &&
        (missing ||
          request !== refreshGeneration.current ||
          expectedGeneration !== getWorkoutDataGeneration())
      )
        void refresh().catch(() => undefined);
    }
  }

  async function copyWorkout(workout: Workout) {
    if (mutationBusy.current) return;
    mutationBusy.current = true;
    const request = ++refreshGeneration.current;
    const expectedGeneration = getWorkoutDataGeneration();
    setDuplicatingWorkoutId(workout.id);
    try {
      const result = await duplicateWorkout(
        workout.id,
        language,
        expectedGeneration,
      );
      if (
        request !== refreshGeneration.current ||
        expectedGeneration !== getWorkoutDataGeneration()
      )
        return;
      setWorkouts(result.workouts);
      hapticSelection();
    } catch {
      if (
        request === refreshGeneration.current &&
        expectedGeneration === getWorkoutDataGeneration()
      )
        showWorkoutStorageError();
    } finally {
      mutationBusy.current = false;
      setDuplicatingWorkoutId(null);
      // A quick tab roundtrip can have skipped its focus refresh while saving.
      if (screenFocused.current && request !== refreshGeneration.current)
        void refresh().catch(() => undefined);
    }
  }

  function editWorkout(workout: Workout) {
    if (mutationBusy.current) return;
    if (workout.id === activeWorkoutId) {
      showActiveWorkoutAlert(workout);
      return;
    }
    if (workout.lockedAt) {
      hapticWarning();
      Alert.alert(
        t("Workout ist geschützt", "Workout is protected"),
        t(
          "Hebe den Schutz zuerst auf, um die Vorlage manuell zu bearbeiten.",
          "Remove protection before editing the template.",
        ),
      );
      return;
    }
    hapticTap();
    router.push({ pathname: "/workout/[id]", params: { id: workout.id } });
  }

  function confirmDelete(workout: Workout) {
    if (mutationBusy.current) return;
    if (workout.id === activeWorkoutId) {
      showActiveWorkoutAlert(workout);
      return;
    }
    if (workout.lockedAt) {
      hapticWarning();
      Alert.alert(
        t("Workout ist geschützt", "Workout is protected"),
        t(
          "Hebe den Schutz zuerst auf, bevor du es löschst.",
          "Remove protection before deleting it.",
        ),
      );
      return;
    }
    hapticTap();
    const expectedGeneration = getWorkoutDataGeneration();
    Alert.alert(
      t("Workout löschen?", "Delete workout?"),
      t(
        "Das Workout wird dauerhaft gelöscht.",
        "This workout will be deleted permanently.",
      ),
      [
        { text: t("Abbrechen", "Cancel"), style: "cancel" },
        {
          text: t("Löschen", "Delete"),
          style: "destructive",
          onPress: async () => {
            if (mutationBusy.current) return;
            mutationBusy.current = true;
            const request = ++refreshGeneration.current;
            let missing = false;
            try {
              const result = await deleteWorkout(
                workout.id,
                expectedGeneration,
              );
              missing = result.status === "missing";
              if (
                request !== refreshGeneration.current ||
                expectedGeneration !== getWorkoutDataGeneration()
              )
                return;
              // The data layer rechecks the active session and protection in
              // the same exclusive operation as removal, not a stale UI read.
              if (result.status === "active") {
                showActiveWorkoutAlert(workout, workout.id);
                return;
              }
              if (result.status === "locked") {
                showWorkoutStorageError();
                return;
              }
              if (result.status !== "deleted") return;
              setWorkouts(result.workouts);
              hapticWarning();
            } catch {
              if (
                request === refreshGeneration.current &&
                expectedGeneration === getWorkoutDataGeneration()
              )
                showWorkoutStorageError();
            } finally {
              mutationBusy.current = false;
              if (
                screenFocused.current &&
                (missing ||
                  request !== refreshGeneration.current ||
                  expectedGeneration !== getWorkoutDataGeneration())
              )
                void refresh().catch(() => undefined);
            }
          },
        },
      ],
    );
  }

  function openActiveWorkout(workoutId: string) {
    if (openingWorkout.current) return;
    openingWorkout.current = true;
    try {
      router.push({
        pathname: "/workout/active/[id]",
        params: { id: workoutId },
      });
    } catch {
      openingWorkout.current = false;
      showWorkoutStorageError();
    }
  }

  function showActiveWorkoutAlert(
    requestedWorkout: Workout,
    runningWorkoutId = activeWorkoutId,
  ) {
    const activeWorkout = workouts.find((item) => item.id === runningWorkoutId);
    hapticWarning();
    Alert.alert(
      t(
        "Training läuft bereits",
        "A workout is already running",
        "Trening już trwa",
      ),
      t(
        `${activeWorkout?.title ?? requestedWorkout.title} bleibt aktiv. Öffne zuerst dieses Training oder brich es dort ab.`,
        `${activeWorkout?.title ?? requestedWorkout.title} remains active. Open it first or cancel it there.`,
        `${activeWorkout?.title ?? requestedWorkout.title} pozostaje aktywny. Najpierw otwórz ten trening lub przerwij go w jego widoku.`,
      ),
      [
        { text: t("Abbrechen", "Cancel", "Anuluj"), style: "cancel" },
        {
          text: t(
            "Laufendes Training öffnen",
            "Open active workout",
            "Otwórz aktywny trening",
          ),
          onPress: () => {
            if (runningWorkoutId) openActiveWorkout(runningWorkoutId);
          },
        },
      ],
    );
  }

  function startWorkout(workout: Workout) {
    if (mutationBusy.current) return;
    if (activeWorkoutId && activeWorkoutId !== workout.id) {
      showActiveWorkoutAlert(workout);
      return;
    }
    hapticAction();
    openActiveWorkout(activeWorkoutId ?? workout.id);
  }

  function showWorkoutStorageError() {
    hapticWarning();
    Alert.alert(
      t(
        "Änderung nicht gespeichert",
        "Change not saved",
        "Nie zapisano zmiany",
      ),
      t(
        "Deine Workouts bleiben unverändert. Bitte versuche es erneut.",
        "Your workouts remain unchanged. Please try again.",
        "Twoje treningi pozostają bez zmian. Spróbuj ponownie.",
      ),
    );
  }

  return (
    <ScreenContainer className="px-5" containerClassName="bg-background">
      <ScrollView
        contentContainerStyle={{ paddingBottom: 128 }}
        showsVerticalScrollIndicator={false}
        contentInsetAdjustmentBehavior="never"
      >
        <View
          testID="home-header"
          style={{ paddingTop: 12, paddingBottom: 20 }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              columnGap: 12,
              rowGap: 8,
            }}
          >
            <ZaymaxWordmark />
            <GlassControlGroup
              style={{ flexDirection: "row", alignItems: "center" }}
            >
              <AppIconPicker onVisibilityChange={setIconPickerOpen} />
              <HeaderButton
                label={t("Historie öffnen", "Open history")}
                icon="book.closed.fill"
                onPress={() => router.push("/training-history" as Href)}
                colors={colors}
              />
              <HeaderButton
                label={t("Einstellungen öffnen", "Open settings")}
                icon="gearshape.fill"
                onPress={() => router.push("/settings")}
                colors={colors}
              />
            </GlassControlGroup>
          </View>
          <View
            testID="home-greeting-row"
            style={{
              marginTop: 12,
              flexDirection: "row",
              flexWrap: "wrap",
              alignItems: "baseline",
              justifyContent: "space-between",
              columnGap: 12,
              rowGap: 2,
            }}
          >
            <Text
              testID="home-greeting"
              className="text-muted"
              style={{
                ...ZAYMAX_DESIGN.typography.sectionTitle,
                fontSize: 19,
                lineHeight: 25,
                fontWeight: "500",
                flexShrink: 1,
                maxWidth: "100%",
              }}
            >
              {greeting}
            </Text>
            <WebsiteShimmer animate={!iconPickerOpen} />
          </View>
        </View>

        <Animated.View
          testID="home-training-card"
          entering={
            reduceMotion
              ? undefined
              : FadeInDown.duration(ZAYMAX_DESIGN.motion.standard)
          }
          style={{
            minHeight: 204,
            position: "relative",
            overflow: "hidden",
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: "transparent",
            paddingHorizontal: 18,
            paddingVertical: 16,
            borderRadius: ZAYMAX_DESIGN.radius.hero,
            borderCurve: "continuous",
            ...ZAYMAX_DESIGN.shadow,
          }}
        >
          <GlassMaterial
            raised
            intensity={30}
            radius={ZAYMAX_DESIGN.radius.hero}
          />
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
            }}
          >
            <View
              style={{
                width: 28,
                height: 28,
                alignItems: "center",
                justifyContent: "center",
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: ZAYMAX_DESIGN.colors.surfaceRaised,
                borderRadius: ZAYMAX_DESIGN.radius.round,
                borderCurve: "continuous",
              }}
            >
              <IconSymbol
                name={
                  nextWorkout ? "figure.strengthtraining.traditional" : "plus"
                }
                size={18}
                color={colors.primary}
              />
            </View>
            <Text
              className="text-muted"
              style={{
                ...ZAYMAX_DESIGN.typography.eyebrow,
                flex: 1,
                minWidth: 0,
                textAlign: "right",
              }}
            >
              {activeWorkoutId
                ? t("Training läuft", "Workout in progress", "Trening w toku")
                : t("Heute", "Today", "Dzisiaj")}
            </Text>
          </View>
          <Text
            testID="home-training-title"
            accessibilityRole="header"
            className="text-foreground"
            style={{
              ...ZAYMAX_DESIGN.typography.pageTitle,
              marginTop: 8,
              fontSize: 27,
              lineHeight: 33,
              maxWidth: "100%",
            }}
          >
            {nextWorkout
              ? nextWorkout.title
              : t(
                  "Bereit fürs Training?",
                  "Ready to train?",
                  "Gotowy na trening?",
                )}
          </Text>
          <Text
            testID="home-training-summary"
            className="text-muted"
            style={{ ...ZAYMAX_DESIGN.typography.body, marginTop: 6 }}
          >
            {nextWorkout
              ? workoutCardSummary(nextWorkout.exercises, language)
              : workoutLoadFailed
                ? t(
                    "Deine Workouts konnten nicht geladen werden. Bitte versuche es erneut.",
                    "Your workouts could not be loaded. Please try again.",
                    "Nie udało się wczytać treningów. Spróbuj ponownie.",
                  )
                : t(
                    "Erstelle deinen ersten Plan und trainiere genau nach deinen Regeln.",
                    "Create your first plan and train by your own rules.",
                    "Stwórz swój pierwszy plan i trenuj na własnych zasadach.",
                  )}
          </Text>
          <Pressable
            testID="home-primary-action"
            accessibilityRole="button"
            accessibilityLabel={
              nextWorkout
                ? activeWorkoutId
                  ? t(
                      "Laufendes Training fortsetzen",
                      "Resume active workout",
                      "Wznów aktywny trening",
                    )
                  : t("Training jetzt starten", "Start workout now")
                : workoutLoadFailed
                  ? t(
                      "Workouts erneut laden",
                      "Reload workouts",
                      "Wczytaj treningi ponownie",
                    )
                  : t("Neues Workout erstellen", "Create new workout")
            }
            onPress={() => {
              if (nextWorkout) {
                startWorkout(nextWorkout);
              } else if (workoutLoadFailed) {
                void refresh().catch(() => undefined);
              } else {
                hapticAction();
                router.push({
                  pathname: "/workout/[id]",
                  params: { id: "new" },
                });
              }
            }}
            style={({ pressed }) => [
              {
                marginTop: 12,
                width: "100%",
                minHeight: 50,
                paddingHorizontal: 14,
                paddingVertical: 10,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: ZAYMAX_DESIGN.colors.action,
                borderRadius: ZAYMAX_DESIGN.radius.round,
                borderCurve: "continuous",
                opacity: pressed ? 0.78 : 1,
              },
            ]}
          >
            <Text
              className="text-background"
              style={{
                ...ZAYMAX_DESIGN.typography.button,
                textAlign: "center",
              }}
            >
              {nextWorkout
                ? activeWorkoutId
                  ? t("Training fortsetzen", "Resume workout", "Wznów trening")
                  : t("Training starten", "Start workout")
                : workoutLoadFailed
                  ? t("Erneut laden", "Try again", "Spróbuj ponownie")
                  : t("Workout erstellen", "Create workout")}
            </Text>
          </Pressable>
          {nextWorkout ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t(
                "Neues Workout erstellen",
                "Create new workout",
              )}
              onPress={() => {
                hapticTap();
                router.push({
                  pathname: "/workout/[id]",
                  params: { id: "new" },
                });
              }}
              style={({ pressed }) => [
                {
                  marginTop: 8,
                  width: "100%",
                  minHeight: 44,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                  borderWidth: 1,
                  borderColor: colors.border,
                  backgroundColor: ZAYMAX_DESIGN.colors.surfaceSoft,
                  borderRadius: ZAYMAX_DESIGN.radius.round,
                  borderCurve: "continuous",
                  opacity: pressed ? 0.65 : 1,
                },
              ]}
            >
              <IconSymbol name="plus" size={18} color={colors.primary} />
              <Text
                className="text-foreground"
                style={{
                  ...ZAYMAX_DESIGN.typography.button,
                  fontSize: 14,
                  flexShrink: 1,
                  textAlign: "center",
                }}
              >
                {t("Neues Workout erstellen", "Create new workout")}
              </Text>
            </Pressable>
          ) : null}
        </Animated.View>

        <View style={{ marginTop: 8 }}>
          <TrainingStreak />
        </View>

        <View
          testID="home-quick-actions"
          style={{
            marginTop: 8,
            gap: 8,
            flexDirection: stackQuickCards ? "column" : "row",
          }}
        >
          <QuickCard
            stacked={stackQuickCards}
            icon="book.closed.fill"
            eyebrow={t("Fortschritt", "Progress", "Postępy")}
            title={t("Historie", "History")}
            onPress={() => router.push("/training-history" as Href)}
            colors={colors}
          />
          <QuickCard
            stacked={stackQuickCards}
            icon="pencil"
            eyebrow={t("Gedanken", "Thoughts", "Myśli")}
            title={t("Tagebuch", "Journal")}
            onPress={() => router.push("/(tabs)/reminders" as Href)}
            colors={colors}
          />
        </View>

        <View
          className="mt-5 flex-row items-end justify-between"
          style={{ flexWrap: "wrap", gap: 8 }}
        >
          <View>
            <Text
              className="text-muted"
              style={ZAYMAX_DESIGN.typography.eyebrow}
            >
              {t("Bibliothek", "Library", "Biblioteka")}
            </Text>
            <Text
              className="mt-1 text-foreground"
              style={ZAYMAX_DESIGN.typography.sectionTitle}
            >
              {t("Deine Pläne", "Your plans")}
            </Text>
          </View>
          <Text className="text-muted" style={ZAYMAX_DESIGN.typography.caption}>
            {workouts.length} {workouts.length === 1 ? "Workout" : "Workouts"} ·{" "}
            {completed} {t("fertig", "done")}
          </Text>
        </View>

        {workoutLoadFailed && workouts.length > 0 ? (
          <GlassButton
            accessibilityLabel={t(
              "Workouts erneut laden",
              "Reload workouts",
              "Wczytaj treningi ponownie",
            )}
            onPress={() => void refresh().catch(() => undefined)}
            surfaceStyle={{ padding: 14, gap: 8 }}
          >
            <IconSymbol
              name="arrow.counterclockwise"
              size={19}
              color={colors.foreground}
            />
            <Text
              style={{
                ...ZAYMAX_DESIGN.typography.caption,
                flexShrink: 1,
                color: colors.muted,
              }}
            >
              {t(
                "Aktualisierung fehlgeschlagen · Erneut laden",
                "Refresh failed · Try again",
                "Błąd odświeżania · Spróbuj ponownie",
              )}
            </Text>
          </GlassButton>
        ) : null}
        {workouts.length ? (
          workouts.map((workout, index) => (
            <WorkoutCard
              key={workout.id}
              workout={workout}
              index={index}
              isActive={workout.id === activeWorkoutId}
              colors={colors}
              language={language}
              onEdit={() => editWorkout(workout)}
              onStart={() => startWorkout(workout)}
              onToggleLock={() => void toggleLock(workout)}
              onDelete={() => confirmDelete(workout)}
              onDuplicate={() => void copyWorkout(workout)}
              duplicateBusy={duplicatingWorkoutId !== null}
              isDuplicating={duplicatingWorkoutId === workout.id}
            />
          ))
        ) : workoutLoadFailed ? null : (
          <View
            className="mt-3 border border-border"
            style={{
              borderRadius: ZAYMAX_DESIGN.radius.card,
              borderCurve: "continuous",
              backgroundColor: ZAYMAX_DESIGN.colors.surfaceSoft,
              padding: ZAYMAX_DESIGN.spacing.card,
            }}
          >
            <Text className="text-base font-semibold text-foreground">
              {t("Noch kein eigenes Workout", "No custom workout yet")}
            </Text>
            <Text className="mt-2 text-sm leading-5 text-muted">
              {t(
                "Erstelle dein erstes Workout und passe jede Übung an deinen Stil an.",
                "Create your first workout and tailor every exercise to your style.",
              )}
            </Text>
          </View>
        )}
      </ScrollView>
    </ScreenContainer>
  );
}

function HeaderButton({
  label,
  icon,
  onPress,
  colors,
}: {
  label: string;
  icon: "book.closed.fill" | "gearshape.fill";
  onPress: () => void;
  colors: any;
}) {
  return (
    <GlassButton
      accessibilityLabel={label}
      onPress={() => {
        hapticTap();
        onPress();
      }}
      style={{ marginLeft: 6 }}
      surfaceStyle={{ width: 44, height: 44 }}
    >
      <IconSymbol
        name={icon}
        size={20}
        weight="medium"
        color={colors.primary}
      />
    </GlassButton>
  );
}

function QuickCard({
  stacked,
  icon,
  eyebrow,
  title,
  onPress,
  colors,
}: {
  stacked: boolean;
  icon: "book.closed.fill" | "pencil";
  eyebrow: string;
  title: string;
  onPress: () => void;
  colors: any;
}) {
  return (
    <Pressable
      testID={icon === "pencil" ? "home-quick-journal" : "home-quick-history"}
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={() => {
        hapticTap();
        onPress();
      }}
      style={({ pressed }) => [
        {
          flexGrow: 1,
          flexBasis: stacked ? "auto" : 0,
          minWidth: 0,
          minHeight: 64,
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: "transparent",
          borderRadius: ZAYMAX_DESIGN.radius.card,
          borderCurve: "continuous",
          paddingHorizontal: 10,
          paddingVertical: 10,
          overflow: "hidden",
          opacity: pressed ? 0.72 : 1,
        },
      ]}
    >
      <GlassMaterial intensity={24} />
      <IconSymbol
        name={icon}
        size={20}
        weight="medium"
        color={colors.primary}
      />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text
          style={{
            color: colors.muted,
            ...ZAYMAX_DESIGN.typography.eyebrow,
          }}
        >
          {eyebrow}
        </Text>
        <Text
          style={{
            color: colors.foreground,
            fontSize: 16,
            lineHeight: 21,
            fontWeight: "600",
          }}
        >
          {title}
        </Text>
      </View>
      <IconSymbol name="chevron.right" size={12} color={colors.muted} />
    </Pressable>
  );
}

function WorkoutCard({
  workout,
  index,
  isActive,
  colors,
  language,
  onEdit,
  onStart,
  onToggleLock,
  onDelete,
  onDuplicate,
  duplicateBusy,
  isDuplicating,
}: {
  workout: Workout;
  index: number;
  isActive: boolean;
  colors: any;
  language: AppLanguage;
  onEdit: () => void;
  onStart: () => void;
  onToggleLock: () => void;
  onDelete: () => void;
  onDuplicate: () => void;
  duplicateBusy: boolean;
  isDuplicating: boolean;
}) {
  const { t } = useLanguage();
  const { reduceMotion } = useGlassPreferences();
  return (
    <Animated.View
      entering={
        reduceMotion
          ? undefined
          : FadeInDown.delay(Math.min(index * 20, 60)).duration(160)
      }
      layout={reduceMotion ? undefined : Layout.duration(140)}
    >
      <View
        style={{
          marginTop: 12,
          minHeight: 152,
          position: "relative",
          overflow: "hidden",
          backgroundColor: "transparent",
          borderWidth: 1,
          borderColor: workout.lockedAt
            ? ZAYMAX_DESIGN.colors.borderStrong
            : colors.border,
          padding: 16,
          borderRadius: ZAYMAX_DESIGN.radius.card,
          borderCurve: "continuous",
        }}
      >
        <GlassMaterial intensity={25} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${t("Workout bearbeiten", "Edit workout")}: ${workout.title}`}
          onPress={onEdit}
          style={({ pressed }) => [
            {
              flexDirection: "row",
              alignItems: "center",
              opacity: pressed ? 0.72 : 1,
            },
          ]}
        >
          <View
            style={{
              marginRight: 12,
              width: 46,
              height: 46,
              alignItems: "center",
              justifyContent: "center",
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: ZAYMAX_DESIGN.colors.surfaceRaised,
              borderRadius: ZAYMAX_DESIGN.radius.round,
              borderCurve: "continuous",
            }}
          >
            <IconSymbol
              name={
                workout.lockedAt
                  ? "lock.fill"
                  : "figure.strengthtraining.traditional"
              }
              size={21}
              color={colors.primary}
            />
          </View>
          <View className="flex-1" style={{ minWidth: 0 }}>
            <Text className="text-lg font-semibold text-foreground">
              {workout.title}
            </Text>
            <Text
              className="mt-1 text-muted"
              style={ZAYMAX_DESIGN.typography.caption}
            >
              {workoutCardSummary(workout.exercises, language)}
            </Text>
            {workout.lockedAt ? (
              <Text
                className="mt-2 text-foreground"
                style={ZAYMAX_DESIGN.typography.caption}
              >
                {t("Geschützt · bleibt auf Home", "Protected · stays on Home")}
              </Text>
            ) : workout.completedAt ? (
              <Text
                style={{
                  marginTop: 8,
                  color: ZAYMAX_DESIGN.colors.success,
                  ...ZAYMAX_DESIGN.typography.caption,
                }}
              >
                ✓ {t("Zuletzt abgeschlossen", "Recently completed")}
              </Text>
            ) : null}
          </View>
          <IconSymbol name="chevron.right" size={20} color={colors.muted} />
        </Pressable>
        <View className="mt-5 flex-row gap-2">
          <Pressable
            testID={`workout-start-${workout.id}`}
            accessibilityRole="button"
            accessibilityLabel={
              isActive
                ? t(
                    "Laufendes Training fortsetzen",
                    "Resume active workout",
                    "Wznów aktywny trening",
                  )
                : t("Training starten", "Start workout", "Rozpocznij trening")
            }
            onPress={onStart}
            style={({ pressed }) => [
              {
                flex: 1,
                minWidth: 0,
                minHeight: 46,
                paddingHorizontal: 12,
                paddingVertical: 12,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: ZAYMAX_DESIGN.colors.surfaceSoft,
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: ZAYMAX_DESIGN.radius.round,
                borderCurve: "continuous",
                opacity: pressed ? 0.75 : 1,
              },
            ]}
          >
            <Text
              className="text-center text-sm font-semibold text-foreground"
              style={{ flexShrink: 1 }}
            >
              {isActive
                ? t("Training fortsetzen", "Resume workout", "Wznów trening")
                : t("Training starten", "Start workout")}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              workout.lockedAt
                ? t("Workout-Schutz aufheben", "Unprotect workout")
                : t("Workout schützen", "Protect workout")
            }
            onPress={onToggleLock}
            style={({ pressed }) => [
              {
                width: 48,
                minHeight: 46,
                alignItems: "center",
                justifyContent: "center",
                borderWidth: 1,
                borderColor: workout.lockedAt ? colors.primary : colors.border,
                borderRadius: ZAYMAX_DESIGN.radius.round,
                borderCurve: "continuous",
                opacity: pressed ? 0.65 : 1,
              },
            ]}
          >
            <IconSymbol
              name={workout.lockedAt ? "lock.fill" : "lock.open.fill"}
              size={20}
              color={workout.lockedAt ? colors.primary : colors.foreground}
            />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("Workout löschen", "Delete workout")}
            onPress={onDelete}
            style={({ pressed }) => [
              {
                width: 48,
                minHeight: 46,
                alignItems: "center",
                justifyContent: "center",
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: ZAYMAX_DESIGN.radius.round,
                borderCurve: "continuous",
                opacity: pressed ? 0.65 : 1,
              },
            ]}
          >
            <IconSymbol name="trash.fill" size={20} color={colors.error} />
          </Pressable>
        </View>
        <Pressable
          testID={`duplicate-workout-${workout.id}`}
          accessibilityRole="button"
          accessibilityLabel={t(
            `Workout duplizieren: ${workout.title}`,
            `Duplicate workout: ${workout.title}`,
            `Duplikuj trening: ${workout.title}`,
          )}
          accessibilityHint={t(
            "Erstellt eine unabhängige, bearbeitbare Kopie der gespeicherten Vorlage.",
            "Creates an independent, editable copy of the saved template.",
            "Tworzy niezależną, edytowalną kopię zapisanego planu.",
          )}
          accessibilityState={{ disabled: duplicateBusy, busy: isDuplicating }}
          disabled={duplicateBusy}
          onPress={onDuplicate}
          style={({ pressed }) => ({
            minHeight: 44,
            marginTop: 4,
            flexDirection: "row",
            alignItems: "center",
            gap: 7,
            opacity: duplicateBusy ? 0.45 : pressed ? 0.65 : 1,
          })}
        >
          <IconSymbol name="doc.on.doc" size={16} color={colors.muted} />
          <Text
            style={{
              ...ZAYMAX_DESIGN.typography.caption,
              color: colors.muted,
              flexShrink: 1,
            }}
          >
            {isDuplicating
              ? t("Wird dupliziert …", "Duplicating …", "Duplikowanie …")
              : t("Duplizieren", "Duplicate", "Duplikuj")}
          </Text>
        </Pressable>
      </View>
    </Animated.View>
  );
}
