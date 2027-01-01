import { useCallback, useMemo, useRef, useState } from "react";
import {
  ActionSheetIOS,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Alert } from "@/lib/app-alert";
import { useFocusEffect, useRouter, type Href } from "expo-router";
import Animated, { FadeInDown, Layout } from "react-native-reanimated";

import { GlassButton } from "@/components/glass-button";
import { MotionPressable as Pressable } from "@/components/motion-pressable";
import { softFadeIn } from "@/components/motion-presets";
import { ScreenContainer } from "@/components/screen-container";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { TrainingStreak } from "@/components/training-streak";
import { ZAYMAX_DESIGN } from "@/constants/zaymax-design";
import { useLanguage, type AppLanguage } from "@/lib/i18n";
import { useGlassPreferences } from "@/lib/glass-preferences";
import { workoutCardSummary } from "@/lib/workout-card-summary";
import { chooseCoachWorkout } from "@/lib/training-coach";
import type { Weekday } from "@/lib/reminders";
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
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [activeWorkoutId, setActiveWorkoutId] = useState<string | null>(null);
  const [expandedWorkoutId, setExpandedWorkoutId] = useState<string | null>(
    null,
  );
  const [duplicatingWorkoutId, setDuplicatingWorkoutId] = useState<
    string | null
  >(null);
  const [workoutLoadFailed, setWorkoutLoadFailed] = useState(false);
  const [coachDays, setCoachDays] = useState<Weekday[] | undefined>(undefined);
  const refreshGeneration = useRef(0);
  const mutationBusy = useRef(false);
  const openingWorkout = useRef(false);
  const nativeOptionsOpen = useRef(false);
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
    // The journal schedule may have changed since the coach plan was generated.
    const days = all.some((workout) => workout.coachProgram)
      ? await import("@/lib/reminders")
          .then((module) => module.loadTrainingDays())
          .catch(() => undefined)
      : undefined;
    if (
      generation !== refreshGeneration.current ||
      dataGeneration !== getWorkoutDataGeneration() ||
      mutationBusy.current
    )
      return;
    const validActiveId = all.some(
      (workout) => workout.id === activeSession?.workoutId,
    )
      ? (activeSession?.workoutId ?? null)
      : null;
    // A screen refresh must never delete a session based on an old snapshot.
    // The active-workout/startup lifecycle handles truly orphaned sessions.
    setWorkouts(all);
    setActiveWorkoutId(validActiveId);
    setCoachDays(days);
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
        setExpandedWorkoutId(null);
        setWorkoutLoadFailed(false);
      }
      void refresh().catch(() => {
        // Keep the last rendered list instead of producing an unhandled error.
      });
      return () => {
        screenFocused.current = false;
        setExpandedWorkoutId(null);
        refreshGeneration.current += 1;
      };
    }, [refresh]),
  );
  const nextWorkout =
    workouts.find((item) => item.id === activeWorkoutId) ??
    chooseCoachWorkout(workouts, new Date(), coachDays) ??
    workouts.find((item) => !item.completedAt) ??
    workouts[0];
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

  function openWorkoutOptions(workout: Workout) {
    hapticSelection();
    if (Platform.OS !== "ios") {
      setExpandedWorkoutId(workout.id);
      return;
    }
    if (nativeOptionsOpen.current) return;
    nativeOptionsOpen.current = true;
    const generation = getWorkoutDataGeneration();
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title: workout.title,
        options: [
          t("Bearbeiten", "Edit", "Edytuj"),
          t("Duplizieren", "Duplicate", "Duplikuj"),
          workout.lockedAt
            ? t("Schutz aufheben", "Unprotect", "Odblokuj")
            : t("Schützen", "Protect", "Chroń"),
          t("Löschen", "Delete", "Usuń"),
          t("Abbrechen", "Cancel", "Anuluj"),
        ],
        destructiveButtonIndex: 3,
        cancelButtonIndex: 4,
        disabledButtonIndices: duplicatingWorkoutId !== null ? [1] : [],
        userInterfaceStyle: "dark",
        tintColor: colors.foreground,
      },
      (choice) => {
        nativeOptionsOpen.current = false;
        if (!screenFocused.current || generation !== getWorkoutDataGeneration())
          return;
        if (choice === 0) editWorkout(workout);
        else if (choice === 1) void copyWorkout(workout);
        else if (choice === 2) void toggleLock(workout);
        else if (choice === 3) confirmDelete(workout);
      },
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
          style={{
            paddingTop: 12,
            paddingBottom: 16,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text
              testID="home-greeting"
              style={{
                ...ZAYMAX_DESIGN.typography.caption,
                color: colors.muted,
              }}
            >
              {greeting}
            </Text>
            <Text
              accessibilityRole="header"
              style={{
                ...ZAYMAX_DESIGN.typography.pageTitle,
                color: colors.foreground,
                marginTop: 2,
              }}
            >
              {t("Heute", "Today", "Dzisiaj")}
            </Text>
          </View>
          <HeaderButton
            label={t("Einstellungen öffnen", "Open settings")}
            icon="gearshape.fill"
            onPress={() => router.push("/settings")}
            colors={colors}
          />
        </View>

        <Animated.View
          testID="home-training-card"
          entering={
            reduceMotion
              ? undefined
              : FadeInDown.duration(ZAYMAX_DESIGN.motion.standard)
          }
          style={{
            padding: 20,
            borderRadius: ZAYMAX_DESIGN.radius.hero,
            borderCurve: "continuous",
            backgroundColor: ZAYMAX_DESIGN.colors.surface,
          }}
        >
          <Text
            style={{
              ...ZAYMAX_DESIGN.typography.eyebrow,
              color: ZAYMAX_DESIGN.colors.accent,
            }}
          >
            {activeWorkoutId
              ? t("Training läuft", "Workout in progress", "Trening w toku")
              : nextWorkout
                ? t("Als Nächstes", "Up next", "Następny")
                : t("Los geht’s", "Let’s go", "Zaczynamy")}
          </Text>
          <Text
            testID="home-training-title"
            accessibilityRole="header"
            style={{
              ...ZAYMAX_DESIGN.typography.pageTitle,
              color: colors.foreground,
              marginTop: 4,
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
            style={{
              ...ZAYMAX_DESIGN.typography.body,
              color: colors.muted,
              marginTop: 4,
            }}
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
            pressFeel="emphasis"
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
                marginTop: 18,
                width: "100%",
                minHeight: 54,
                paddingHorizontal: 16,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: ZAYMAX_DESIGN.colors.action,
                borderRadius: ZAYMAX_DESIGN.radius.round,
                borderCurve: "continuous",
                opacity: pressed ? 0.82 : 1,
              },
            ]}
          >
            <Text
              style={{
                ...ZAYMAX_DESIGN.typography.button,
                color: ZAYMAX_DESIGN.colors.onAction,
                textAlign: "center",
              }}
            >
              {nextWorkout
                ? activeWorkoutId
                  ? t("Training fortsetzen", "Resume workout", "Wznów trening")
                  : t("Los geht’s", "Let’s go", "Zaczynamy")
                : workoutLoadFailed
                  ? t("Erneut laden", "Try again", "Spróbuj ponownie")
                  : t("Workout erstellen", "Create workout")}
            </Text>
          </Pressable>
        </Animated.View>

        <View style={{ marginTop: 8 }}>
          <TrainingStreak variant="tiles" />
        </View>
        <View
          style={{
            marginTop: 12,
            backgroundColor: ZAYMAX_DESIGN.colors.surface,
            borderRadius: ZAYMAX_DESIGN.radius.card,
            borderCurve: "continuous",
            overflow: "hidden",
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t(
              "Trainingsassistent öffnen",
              "Open training coach",
              "Otwórz asystenta treningowego",
            )}
            onPress={() => router.push("/training-coach" as Href)}
            style={{
              minHeight: 56,
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              paddingHorizontal: 16,
              paddingVertical: 12,
            }}
          >
            <IconSymbol
              name="dumbbell.fill"
              size={21}
              color={ZAYMAX_DESIGN.colors.accent}
            />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text
                style={{
                  color: colors.foreground,
                  fontSize: 16,
                  fontWeight: "600",
                }}
              >
                {t(
                  "Trainingsassistent",
                  "Training coach",
                  "Asystent treningowy",
                )}
              </Text>
              <Text style={{ color: colors.muted, fontSize: 13 }}>
                {t(
                  "Dein persönlicher Trainingsplan",
                  "Your personal training plan",
                  "Twój osobisty plan treningowy",
                )}
              </Text>
            </View>
            <IconSymbol name="chevron.right" size={18} color={colors.muted} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t(
              "Übungsbibliothek öffnen",
              "Open exercise library",
              "Otwórz bibliotekę ćwiczeń",
            )}
            onPress={() => router.push("/exercise-library" as Href)}
            style={{
              minHeight: 52,
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              paddingHorizontal: 16,
              paddingVertical: 10,
              borderTopWidth: StyleSheet.hairlineWidth,
              borderTopColor: colors.border,
            }}
          >
            <IconSymbol
              name="book.closed.fill"
              size={20}
              color={colors.foreground}
            />
            <Text style={{ flex: 1, color: colors.foreground, fontSize: 16 }}>
              {t("Übungsbibliothek", "Exercise library", "Biblioteka ćwiczeń")}
            </Text>
            <IconSymbol name="chevron.right" size={18} color={colors.muted} />
          </Pressable>
        </View>

        <View
          style={{
            marginTop: 28,
            marginBottom: 4,
            flexDirection: "row",
            alignItems: "baseline",
            justifyContent: "space-between",
            gap: 8,
          }}
        >
          <Text
            style={{
              ...ZAYMAX_DESIGN.typography.sectionTitle,
              color: colors.foreground,
            }}
          >
            {t("Deine Pläne", "Your plans")}
          </Text>
          <Pressable
            testID="home-history-link"
            accessibilityRole="button"
            accessibilityLabel={t("Historie öffnen", "Open history")}
            hitSlop={8}
            onPress={() => {
              hapticTap();
              router.push("/training-history" as Href);
            }}
            style={({ pressed }) => ({
              minHeight: 44,
              minWidth: 44,
              justifyContent: "center",
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <Text
              style={{
                ...ZAYMAX_DESIGN.typography.caption,
                color: colors.muted,
              }}
            >
              {t("Historie", "History")} ›
            </Text>
          </Pressable>
        </View>

        {workoutLoadFailed && workouts.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t(
              "Workouts erneut laden",
              "Reload workouts",
              "Wczytaj treningi ponownie",
            )}
            onPress={() => void refresh().catch(() => undefined)}
            style={({ pressed }) => ({
              minHeight: 44,
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <IconSymbol
              name="arrow.counterclockwise"
              size={17}
              color={colors.muted}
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
          </Pressable>
        ) : null}

        <View
          testID="home-plan-list"
          style={{
            marginTop: 8,
            borderRadius: ZAYMAX_DESIGN.radius.card,
            borderCurve: "continuous",
            backgroundColor: ZAYMAX_DESIGN.colors.surface,
            overflow: "hidden",
          }}
        >
          {workouts.map((workout, index) => (
            <WorkoutRow
              key={workout.id}
              workout={workout}
              index={index}
              isActive={workout.id === activeWorkoutId}
              expanded={expandedWorkoutId === workout.id}
              colors={colors}
              language={language}
              onToggleExpanded={() => openWorkoutOptions(workout)}
              onCloseMenu={() => setExpandedWorkoutId(null)}
              onEdit={() => editWorkout(workout)}
              onStart={() => startWorkout(workout)}
              onToggleLock={() => void toggleLock(workout)}
              onDelete={() => confirmDelete(workout)}
              onDuplicate={() => void copyWorkout(workout)}
              duplicateBusy={duplicatingWorkoutId !== null}
              isDuplicating={duplicatingWorkoutId === workout.id}
            />
          ))}
          <Pressable
            testID="home-new-workout"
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
            style={({ pressed }) => ({
              minHeight: 56,
              paddingHorizontal: 16,
              flexDirection: "row",
              alignItems: "center",
              gap: 10,
              borderTopWidth: workouts.length ? StyleSheet.hairlineWidth : 0,
              borderTopColor: colors.border,
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <IconSymbol
              name="plus"
              size={18}
              color={ZAYMAX_DESIGN.colors.accent}
            />
            <Text
              style={{
                ...ZAYMAX_DESIGN.typography.body,
                fontWeight: "500",
                color: ZAYMAX_DESIGN.colors.accent,
              }}
            >
              {t("Neues Workout", "New workout", "Nowy trening")}
            </Text>
          </Pressable>
        </View>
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
  icon: "gearshape.fill";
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
      surfaceStyle={{ width: 44, height: 44 }}
    >
      <IconSymbol
        name={icon}
        size={20}
        weight="medium"
        color={colors.foreground}
      />
    </GlassButton>
  );
}

function WorkoutRow({
  workout,
  index,
  isActive,
  expanded,
  colors,
  language,
  onToggleExpanded,
  onCloseMenu,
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
  expanded: boolean;
  colors: any;
  language: AppLanguage;
  onToggleExpanded: () => void;
  onCloseMenu: () => void;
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
  const summary = workoutCardSummary(workout.exercises, language);
  const status = isActive
    ? t("Läuft gerade", "In progress", "W toku")
    : workout.lockedAt
      ? t("Geschützt", "Protected", "Chroniony")
      : workout.completedAt
        ? t("Zuletzt abgeschlossen", "Recently completed")
        : null;
  return (
    <Animated.View
      testID={`home-plan-row-${workout.id}`}
      entering={
        reduceMotion
          ? undefined
          : FadeInDown.delay(Math.min(index * 20, 60)).duration(160)
      }
      layout={reduceMotion ? undefined : Layout.duration(140)}
      style={{
        borderTopWidth: index === 0 ? 0 : StyleSheet.hairlineWidth,
        borderTopColor: colors.border,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center" }}>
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
              : `${t("Training starten", "Start workout", "Rozpocznij trening")}: ${workout.title}`
          }
          onPress={onStart}
          style={({ pressed }) => ({
            flex: 1,
            minWidth: 0,
            minHeight: 64,
            paddingLeft: 16,
            paddingVertical: 12,
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <View
            style={{
              width: 36,
              height: 36,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: ZAYMAX_DESIGN.radius.round,
              borderCurve: "continuous",
              backgroundColor: isActive
                ? ZAYMAX_DESIGN.colors.action
                : ZAYMAX_DESIGN.colors.accentSoft,
            }}
          >
            <IconSymbol
              name={workout.lockedAt && !isActive ? "lock.fill" : "play.fill"}
              size={15}
              color={
                isActive
                  ? ZAYMAX_DESIGN.colors.onAction
                  : ZAYMAX_DESIGN.colors.accent
              }
            />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text
              numberOfLines={1}
              style={{
                ...ZAYMAX_DESIGN.typography.body,
                fontWeight: "600",
                color: colors.foreground,
              }}
            >
              {workout.title}
            </Text>
            <Text
              numberOfLines={1}
              style={{
                ...ZAYMAX_DESIGN.typography.caption,
                color: isActive ? ZAYMAX_DESIGN.colors.accent : colors.muted,
                marginTop: 1,
              }}
            >
              {status ? `${status} · ${summary}` : summary}
            </Text>
          </View>
        </Pressable>
        <Pressable
          testID={`workout-options-${workout.id}`}
          accessibilityRole="button"
          accessibilityLabel={t(
            `Optionen für ${workout.title}`,
            `Options for ${workout.title}`,
            `Opcje: ${workout.title}`,
          )}
          accessibilityState={{ expanded }}
          onPress={onToggleExpanded}
          style={({ pressed }) => ({
            width: 52,
            minHeight: 64,
            alignItems: "center",
            justifyContent: "center",
            opacity: pressed ? 0.5 : 1,
          })}
        >
          <IconSymbol name="ellipsis" size={18} color={colors.muted} />
        </Pressable>
      </View>
      {expanded ? (
        <Modal
          visible
          transparent
          animationType="none"
          onRequestClose={onCloseMenu}
          statusBarTranslucent
        >
          <View
            style={{
              flex: 1,
              justifyContent: "center",
              alignItems: "center",
              padding: 24,
              backgroundColor: "rgba(0,0,0,0.5)",
            }}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t(
                "Menü schließen",
                "Close menu",
                "Zamknij menu",
              )}
              onPress={onCloseMenu}
              style={StyleSheet.absoluteFill}
            />
            <Animated.View
              entering={softFadeIn(reduceMotion)}
              accessibilityViewIsModal
              onAccessibilityEscape={onCloseMenu}
              style={{
                width: "100%",
                maxWidth: 340,
                maxHeight: "80%",
                borderRadius: ZAYMAX_DESIGN.radius.card,
                borderCurve: "continuous",
                backgroundColor: ZAYMAX_DESIGN.colors.surfaceRaised,
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: colors.border,
                overflow: "hidden",
              }}
            >
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  paddingLeft: 20,
                  paddingRight: 8,
                  paddingVertical: 8,
                }}
              >
                <Text
                  numberOfLines={2}
                  style={{
                    ...ZAYMAX_DESIGN.typography.body,
                    flex: 1,
                    color: colors.foreground,
                    fontWeight: "600",
                  }}
                >
                  {workout.title}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("Schließen", "Close", "Zamknij")}
                  onPress={onCloseMenu}
                  style={{
                    width: 44,
                    height: 44,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <IconSymbol name="xmark" size={17} color={colors.muted} />
                </Pressable>
              </View>
              <ScrollView bounces={false} style={{ flexGrow: 0 }}>
                <View
                  testID={`workout-actions-${workout.id}`}
                  style={{
                    flexDirection: "column",
                    paddingHorizontal: 8,
                    paddingBottom: 8,
                  }}
                >
                  <RowAction
                    icon="pencil"
                    label={t("Bearbeiten", "Edit", "Edytuj")}
                    accessibilityLabel={`${t("Workout bearbeiten", "Edit workout")}: ${workout.title}`}
                    onPress={() => {
                      onCloseMenu();
                      onEdit();
                    }}
                    color={colors.foreground}
                  />
                  <RowAction
                    icon="doc.on.doc"
                    testID={`duplicate-workout-${workout.id}`}
                    label={
                      isDuplicating
                        ? t(
                            "Wird dupliziert …",
                            "Duplicating …",
                            "Duplikowanie …",
                          )
                        : t("Duplizieren", "Duplicate", "Duplikuj")
                    }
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
                    disabled={duplicateBusy}
                    busy={isDuplicating}
                    onPress={() => {
                      onCloseMenu();
                      onDuplicate();
                    }}
                    color={colors.foreground}
                  />
                  <RowAction
                    icon={workout.lockedAt ? "lock.open.fill" : "lock.fill"}
                    label={
                      workout.lockedAt
                        ? t("Schutz aufheben", "Unprotect", "Odblokuj")
                        : t("Schützen", "Protect", "Chroń")
                    }
                    accessibilityLabel={
                      workout.lockedAt
                        ? t("Workout-Schutz aufheben", "Unprotect workout")
                        : t("Workout schützen", "Protect workout")
                    }
                    onPress={() => {
                      onCloseMenu();
                      onToggleLock();
                    }}
                    color={colors.foreground}
                  />
                  <RowAction
                    icon="trash.fill"
                    label={t("Löschen", "Delete", "Usuń")}
                    accessibilityLabel={t("Workout löschen", "Delete workout")}
                    onPress={() => {
                      onCloseMenu();
                      onDelete();
                    }}
                    color={ZAYMAX_DESIGN.colors.danger}
                  />
                </View>
              </ScrollView>
            </Animated.View>
          </View>
        </Modal>
      ) : null}
    </Animated.View>
  );
}

function RowAction({
  icon,
  testID,
  label,
  accessibilityLabel,
  onPress,
  color,
  accessibilityHint,
  disabled = false,
  busy = false,
}: {
  icon: "pencil" | "doc.on.doc" | "lock.fill" | "lock.open.fill" | "trash.fill";
  testID?: string;
  label: string;
  accessibilityLabel: string;
  accessibilityHint?: string;
  onPress: () => void;
  color: string;
  disabled?: boolean;
  busy?: boolean;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled, busy }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 52,
        paddingHorizontal: 12,
        paddingVertical: 12,
        flexDirection: "row",
        alignItems: "center",
        gap: 14,
        borderRadius: ZAYMAX_DESIGN.radius.input,
        borderCurve: "continuous",
        backgroundColor: pressed
          ? ZAYMAX_DESIGN.colors.surfaceSoft
          : "transparent",
        opacity: disabled ? 0.4 : pressed ? 0.55 : 1,
      })}
    >
      <IconSymbol name={icon} size={20} color={color} />
      <Text style={{ ...ZAYMAX_DESIGN.typography.body, flexShrink: 1, color }}>
        {label}
      </Text>
    </Pressable>
  );
}
