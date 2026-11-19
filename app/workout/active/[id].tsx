import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Modal,
  PixelRatio,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import Animated, {
  FadeInDown,
  Layout,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import * as Sharing from "expo-sharing";
import { captureRef, releaseCapture } from "react-native-view-shot";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GlassMaterial } from "@/components/glass-material";
import { Alert } from "@/lib/app-alert";
import { GlassButton } from "@/components/glass-button";
import { MotionPressable } from "@/components/motion-pressable";
import { GoldAccent } from "@/components/gold-accent";
import { ScreenContainer } from "@/components/screen-container";
import {
  TrainingStory,
  trainingStoryCaptureSize,
} from "@/components/training-story";
import { WorkoutRestTimer } from "@/components/workout-rest-timer";
import { WorkoutRestDock } from "@/components/workout-rest-dock";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { ZAYMAX_DESIGN } from "@/constants/zaymax-design";
import { TrainingStreak } from "@/components/training-streak";
import { normalizeFeedbackSettings } from "@/lib/feedback-settings";
import { playAppSound } from "@/lib/app-sounds";
import { feedbackForCompletedSet } from "@/lib/workout-feedback";
import { flushForegroundRestFeedback } from "@/lib/rest-timer-feedback";
import { refreshSettingsInOrder } from "@/lib/settings-updates";
import {
  cancelRestTimerNotification,
  syncRestTimerNotification,
} from "@/lib/rest-timer-notifications";
import {
  ActiveSessionChangedError,
  clearActiveSession,
  completedValuesForTemplate,
  displayWeight,
  finalizeCompletedWorkout,
  gainsForSet,
  getWorkoutDataGeneration,
  initializeActiveSession,
  loadActiveSession,
  loadSettings,
  loadWorkoutHistory,
  loadWorkouts,
  restoreExerciseSetValues,
  runWorkoutDataTask,
  saveActiveSession,
  setValuesForExercise,
  toKg,
  uid,
  weightGainInKg,
  WorkoutDataChangedError,
  type ActiveSession,
  type ActiveSetValue,
  type SetGains,
  type WeightUnit,
  type Workout,
  type WorkoutEffort,
  type WorkoutHistoryEntry,
} from "@/lib/workouts";
import { useColors } from "@/hooks/use-colors";
import { useWorkoutInputEditing } from "@/hooks/use-workout-input-editing";
import {
  hapticAction,
  hapticSelection,
  hapticSuccess,
  hapticTap,
  hapticWarning,
} from "@/lib/haptics";
import { useLanguage, usesDecimalComma } from "@/lib/i18n";
import { useGlassPreferences } from "@/lib/glass-preferences";
import { findLastPerformedSet } from "@/lib/workout-history";
import {
  calculateRunningWorkoutSeconds,
  calculateWorkoutDurationSeconds,
  formatWorkoutDuration,
  formatWorkoutClock,
  normalizeWorkoutStartedAt,
} from "@/lib/workout-duration";

const DEFAULT_REST = 90;
const PROGRESS_GOLD = ZAYMAX_DESIGN.colors.gold;
const EFFORT_OPTIONS: {
  value: WorkoutEffort;
  deLabel: string;
  enLabel: string;
  plLabel: string;
  deDetail: string;
  enDetail: string;
  plDetail: string;
}[] = [
  {
    value: "leicht",
    deLabel: "Leicht",
    enLabel: "Easy",
    plLabel: "Lekko",
    deDetail: "Noch viel Luft",
    enDetail: "Plenty left",
    plDetail: "Duży zapas",
  },
  {
    value: "gut",
    deLabel: "Gut",
    enLabel: "Good",
    plLabel: "Dobrze",
    deDetail: "Genau richtig",
    enDetail: "Just right",
    plDetail: "W sam raz",
  },
  {
    value: "hart",
    deLabel: "Hart",
    enLabel: "Hard",
    plLabel: "Ciężko",
    deDetail: "Am Limit",
    enDetail: "At the limit",
    plDetail: "Na granicy",
  },
];

type Improvement = SetGains & {
  exerciseId: string;
  setIndex: number;
  sequence: number;
};
type CompletionSummary = {
  workoutTitle: string;
  exerciseCount: number;
  skippedExerciseCount: number;
  durationSeconds: number;
  completedSets: number;
  totalVolumeKg: number;
  improvementCount: number;
  personalBestCount: number;
  effort: WorkoutEffort;
};

function displayWeightGain(weightGainKg: number, unit: WeightUnit) {
  const value = unit === "lbs" ? weightGainKg * 2.20462 : weightGainKg;
  return Number(value.toFixed(2));
}

function restSecondsRemaining(
  restEndsAt: string | undefined,
  nowMs = Date.now(),
) {
  if (!restEndsAt) return 0;
  const endMs = Date.parse(restEndsAt);
  if (!Number.isFinite(endMs)) return 0;
  return Math.max(0, Math.min(600, Math.ceil((endMs - nowMs) / 1000)));
}

export default function ActiveWorkoutScreen() {
  const { width: screenWidth, fontScale } = useWindowDimensions();
  const stackedNumberFields = screenWidth < 360 || fontScale > 1.15;
  const colors = useColors("dark");
  const { reduceMotion } = useGlassPreferences();
  const insets = useSafeAreaInsets();
  const { editingNumbers, onInputFocusChange } = useWorkoutInputEditing();
  const [restDockHeight, setRestDockHeight] = useState(72);
  const restDockBottom = Math.max(insets.bottom, 12);
  const [feedbackSettings, setFeedbackSettings] = useState(() =>
    normalizeFeedbackSettings({}),
  );
  const feedbackSettingsRef = useRef(feedbackSettings);
  const rewardedSets = useRef(new Set<string>());
  const previousSetCounts = useRef<Record<string, number>>({});
  // Keep scroll geometry stable. While typing this also clears the dismiss button.
  const restDockClearance = feedbackSettings.restTimerEnabled
    ? restDockHeight + restDockBottom + 16
    : 24;
  const { language, t } = useLanguage();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [workout, setWorkout] = useState<Workout | null>(null);
  const [session, setSession] = useState<ActiveSession | null>(null);
  const [loadIssue, setLoadIssue] = useState<"missing" | "failed" | null>(null);
  const [timerRunning, setTimerRunning] = useState(false);
  const [restDisplayRemaining, setRestDisplayRemaining] = useState(0);
  const [workoutElapsedSeconds, setWorkoutElapsedSeconds] = useState(0);
  const [weightUnit, setWeightUnit] = useState<WeightUnit>("kg");
  const [effortPromptVisible, setEffortPromptVisible] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [aborting, setAborting] = useState(false);
  const [sharePreviewVisible, setSharePreviewVisible] = useState(false);
  const [sharingStory, setSharingStory] = useState(false);
  const sharingStoryRef = useRef(false);
  const finishingRef = useRef(false);
  const abortingRef = useRef(false);
  const sessionRef = useRef<ActiveSession | null>(null);
  const lastQueuedSession = useRef<ActiveSession | null>(null);
  const viewActive = useRef(true);
  const viewGeneration = useRef(0);
  const dataGeneration = useRef(getWorkoutDataGeneration());
  const finishRequestedAtRef = useRef<number | null>(null);
  const storyRef = useRef<View>(null);
  const [completionSummary, setCompletionSummary] =
    useState<CompletionSummary | null>(null);
  const [improvement, setImprovement] = useState<Improvement | null>(null);
  const improvementTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const improvementSequence = useRef(0);
  const saveWarningShown = useRef(false);
  const emeraldFlash = useSharedValue(0);
  const emeraldStyle = useAnimatedStyle(() => ({
    opacity: emeraldFlash.value,
  }));
  const progressFill = useSharedValue(0);
  const progressStyle = useAnimatedStyle(() => ({
    width: `${progressFill.value}%` as `${number}%`,
  }));

  useFocusEffect(
    useCallback(() => {
      viewActive.current = true;
      return () => {
        viewActive.current = false;
        viewGeneration.current += 1;
      };
      // A reused route id must invalidate pending UI results, even while focused.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id]),
  );

  const updateSession = useCallback(
    (updater: (current: ActiveSession) => ActiveSession) => {
      if (finishingRef.current || abortingRef.current) return;
      if (dataGeneration.current !== getWorkoutDataGeneration()) return;
      const current = sessionRef.current;
      if (!current) return;
      const next = updater(current);
      sessionRef.current = next;
      setSession(next);
    },
    [],
  );

  useEffect(() => {
    let mounted = true;
    const expectedGeneration = getWorkoutDataGeneration();
    dataGeneration.current = expectedGeneration;
    void (async () => {
      try {
        const [allWorkouts, existing, settings, history] =
          await runWorkoutDataTask(() =>
            Promise.all([
              loadWorkouts(),
              loadActiveSession(),
              loadSettings(),
              loadWorkoutHistory(),
            ]),
          );
        if (!mounted) return;
        if (existing?.workoutId && existing.workoutId !== id) {
          const existingWorkout = allWorkouts.find(
            (item) => item.id === existing.workoutId,
          );
          if (existingWorkout) {
            if (mounted) {
              router.replace({
                pathname: "/workout/active/[id]",
                params: { id: existingWorkout.id },
              });
            }
            return;
          }
        }
        const found = allWorkouts.find((item) => item.id === id);
        if (!found) {
          if (mounted) setLoadIssue("missing");
          return;
        }
        const canResume = existing?.workoutId === id;
        const openedAt = new Date().toISOString();
        const initial: ActiveSession = {
          workoutId: id!,
          startedAt: canResume
            ? normalizeWorkoutStartedAt(existing.startedAt, openedAt)
            : openedAt,
          // Kept in storage for backwards compatibility. The visible and
          // final duration is derived from startedAt so iOS suspension counts.
          activeElapsedSeconds: 0,
          skippedExercises: canResume
            ? { ...(existing.skippedExercises ?? {}) }
            : {},
          completedSets: {},
          setValues: {},
          baselineSetValues: {},
          restSeconds: settings.restSeconds || DEFAULT_REST,
          restRemaining: canResume ? (existing.restRemaining ?? 0) : 0,
          restEndsAt: canResume ? existing.restEndsAt : undefined,
        };

        found.exercises.forEach((exercise) => {
          const templateValues = setValuesForExercise(exercise);
          const resumedValues = canResume
            ? existing.setValues?.[exercise.id]
            : undefined;
          const values = restoreExerciseSetValues(exercise, resumedValues);
          const resumedBaseline = canResume
            ? existing.baselineSetValues?.[exercise.id]
            : undefined;
          const baseline = values.map((value, setIndex) => {
            const historicalSet = findLastPerformedSet(
              history,
              found.id,
              exercise,
              setIndex + 1,
            );
            const historicalValue = historicalSet
              ? {
                  reps: historicalSet.reps,
                  weightKg: historicalSet.weightKg ?? null,
                }
              : undefined;
            return {
              ...((canResume ? resumedBaseline?.[setIndex] : historicalValue) ??
                templateValues[setIndex] ??
                value),
            };
          });
          const savedChecks = canResume
            ? (existing.completedSets?.[exercise.id] ?? [])
            : [];
          initial.setValues[exercise.id] = values;
          initial.baselineSetValues[exercise.id] = baseline;
          initial.completedSets[exercise.id] = values.map(
            (_, setIndex) => savedChecks[setIndex] ?? false,
          );
        });

        const resumedRest = restSecondsRemaining(initial.restEndsAt);
        if (!normalizeFeedbackSettings(settings).restTimerEnabled) {
          initial.restRemaining = 0;
          initial.restEndsAt = undefined;
        } else if (resumedRest > 0) {
          initial.restRemaining = resumedRest;
        } else {
          const pausedRest = initial.restEndsAt
            ? 0
            : Math.max(0, Math.min(600, initial.restRemaining));
          initial.restEndsAt = undefined;
          initial.restRemaining = pausedRest;
        }
        if (!mounted) return;
        await initializeActiveSession(initial, existing, expectedGeneration);
        if (!mounted) return;
        setWorkout(found);
        setWeightUnit(settings.weightUnit);
        feedbackSettingsRef.current = normalizeFeedbackSettings(settings);
        setFeedbackSettings(feedbackSettingsRef.current);
        rewardedSets.current = new Set(
          Object.entries(initial.completedSets).flatMap(
            ([exerciseId, checks]) =>
              checks.flatMap((checked, index) =>
                checked ? [`${exerciseId}:${index}`] : [],
              ),
          ),
        );
        previousSetCounts.current = {};
        for (const exercise of found.exercises) {
          const previous = history
            .filter((entry) => entry.workoutId === found.id)
            .flatMap((entry) => {
              const match =
                entry.exercises.find(
                  (item) => item.exerciseId === exercise.id,
                ) ??
                entry.exercises.find(
                  (item) =>
                    item.name.trim().toLocaleLowerCase("de-DE") ===
                    exercise.name.trim().toLocaleLowerCase("de-DE"),
                );
              return match && !match.skipped ? [match] : [];
            })
            .find((item) => item.sets.some((set) => set.reps > 0));
          if (previous)
            previousSetCounts.current[exercise.id] = previous.sets.filter(
              (set) => set.reps > 0,
            ).length;
        }
        sessionRef.current = initial;
        setWorkoutElapsedSeconds(
          calculateRunningWorkoutSeconds(
            initial.startedAt,
            Date.parse(openedAt),
          ),
        );
        setRestDisplayRemaining(initial.restRemaining);
        setTimerRunning(Boolean(initial.restEndsAt));
        setSession(initial);
      } catch {
        if (mounted) setLoadIssue("failed");
      }
    })();
    return () => {
      mounted = false;
    };
  }, [id, router]);

  const sessionLoaded = Boolean(session);
  useFocusEffect(
    useCallback(() => {
      let current = true;
      if (sessionLoaded) {
        const expectedGeneration = dataGeneration.current;
        void refreshSettingsInOrder(
          (settings) => {
            const next = normalizeFeedbackSettings(settings);
            feedbackSettingsRef.current = next;
            setFeedbackSettings(next);
            setWeightUnit(settings.weightUnit);
            if (!next.restTimerEnabled) {
              setTimerRunning(false);
              setRestDisplayRemaining(0);
              updateSession((value) => ({
                ...value,
                restRemaining: 0,
                restEndsAt: undefined,
              }));
              void cancelRestTimerNotification();
            }
          },
          () => current && expectedGeneration === getWorkoutDataGeneration(),
        ).catch(() => undefined);
      }
      return () => {
        current = false;
      };
    }, [sessionLoaded, updateSession]),
  );

  useEffect(() => {
    if (dataGeneration.current !== getWorkoutDataGeneration()) return;
    // A pause keeps running while this route loads or fails to load. Only a
    // loaded session owns the shared reminder; completion/abort cancel directly.
    if (!session?.workoutId || !sessionRef.current) return;
    // Direct timer controls already synchronize their latest deadline. An older
    // render must not re-schedule/cancel that deadline while React catches up.
    if (
      sessionRef.current?.restEndsAt !== session?.restEndsAt ||
      sessionRef.current?.workoutId !== session?.workoutId ||
      sessionRef.current?.startedAt !== session?.startedAt
    )
      return;
    if (
      timerRunning &&
      session?.restEndsAt &&
      feedbackSettings.restTimerEnabled
    ) {
      void syncRestTimerNotification({
        endsAt: session.restEndsAt,
        sessionId: `${session.workoutId}:${session.startedAt}`,
        settings: {
          ...feedbackSettings,
          restSeconds: session.restSeconds,
          weightUnit,
        },
        language,
      });
    } else {
      void cancelRestTimerNotification();
    }
  }, [
    timerRunning,
    session?.restEndsAt,
    session?.workoutId,
    session?.startedAt,
    session?.restSeconds,
    feedbackSettings,
    weightUnit,
    language,
  ]);

  useEffect(() => {
    const updateClock = () => {
      const current = sessionRef.current;
      if (!current) return;
      const elapsed = calculateRunningWorkoutSeconds(
        current.startedAt,
        finishRequestedAtRef.current ?? Date.now(),
      );
      setWorkoutElapsedSeconds(elapsed);
    };
    updateClock();
    const interval = setInterval(updateClock, 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (
      !feedbackSettings.restTimerEnabled ||
      !timerRunning ||
      !session?.restEndsAt
    )
      return;
    const expectedEnd = session.restEndsAt;
    const tick = () => {
      if (!sessionRef.current || finishingRef.current || abortingRef.current)
        return;
      if (
        dataGeneration.current !== getWorkoutDataGeneration() ||
        sessionRef.current.restEndsAt !== expectedEnd
      )
        return;
      const remaining = restSecondsRemaining(session.restEndsAt);
      setRestDisplayRemaining(remaining);
      if (remaining > 0) return;

      // Either the global deadline or this visual tick can finish first.
      // The shared controller consumes the cue once before clearing the timer.
      flushForegroundRestFeedback(expectedEnd);
      setTimerRunning(false);
      updateSession((current) => ({
        ...current,
        restRemaining: 0,
        restEndsAt: undefined,
      }));
    };
    tick();
    const interval = setInterval(() => {
      tick();
    }, 1000);
    return () => clearInterval(interval);
  }, [
    session?.restEndsAt,
    timerRunning,
    feedbackSettings.restTimerEnabled,
    updateSession,
  ]);

  useEffect(() => {
    if (!session || finishingRef.current || abortingRef.current) return;
    if (sessionRef.current !== session) return;
    const expectedGeneration = dataGeneration.current;
    const expectedView = viewGeneration.current;
    lastQueuedSession.current = session;
    void saveActiveSession(session, expectedGeneration).catch((error) => {
      if (error instanceof WorkoutDataChangedError) return;
      if (error instanceof ActiveSessionChangedError) {
        sessionRef.current = null;
        setLoadIssue("failed");
        setTimerRunning(false);
        return;
      }
      if (!viewActive.current || viewGeneration.current !== expectedView)
        return;
      if (saveWarningShown.current) return;
      saveWarningShown.current = true;
      Alert.alert(
        t(
          "Training konnte nicht zwischengespeichert werden",
          "Workout could not be saved temporarily",
          "Nie udało się tymczasowo zapisać treningu",
        ),
        t(
          "Lasse das Training geöffnet und versuche es gleich erneut.",
          "Keep the workout open and try again shortly.",
          "Pozostaw trening otwarty i spróbuj ponownie za chwilę.",
        ),
      );
    });
  }, [session, t]);

  useEffect(
    () => () => {
      if (improvementTimer.current) clearTimeout(improvementTimer.current);
      // Navigation can unmount the screen between an input callback and its
      // persistence effect. Flush only that unqueued snapshot; never re-save
      // an unchanged hidden screen over a newer mounted screen's work.
      const current = sessionRef.current;
      if (
        !current ||
        current === lastQueuedSession.current ||
        finishingRef.current ||
        abortingRef.current ||
        dataGeneration.current !== getWorkoutDataGeneration()
      )
        return;
      lastQueuedSession.current = current;
      void saveActiveSession(current, dataGeneration.current).catch(
        () => undefined,
      );
    },
    [],
  );

  const completedCount = useMemo(
    () =>
      session
        ? Object.entries(session.completedSets).reduce(
            (sum, [exerciseId, sets]) =>
              session.skippedExercises[exerciseId]
                ? sum
                : sum + sets.filter(Boolean).length,
            0,
          )
        : 0,
    [session],
  );
  const totalSets = useMemo(
    () =>
      session
        ? Object.entries(session.setValues).reduce(
            (sum, [exerciseId, values]) =>
              session.skippedExercises[exerciseId] ? sum : sum + values.length,
            0,
          )
        : 0,
    [session],
  );
  const progress =
    totalSets === 0 ? 100 : Math.min(100, (completedCount / totalSets) * 100);
  const timerText = `${String(Math.floor(restDisplayRemaining / 60)).padStart(2, "0")}:${String(restDisplayRemaining % 60).padStart(2, "0")}`;

  useEffect(() => {
    progressFill.value = withTiming(progress, {
      duration: ZAYMAX_DESIGN.motion.standard,
    });
  }, [progress, progressFill]);

  function updateSetValue(
    exerciseId: string,
    setIndex: number,
    patch: Partial<ActiveSetValue>,
  ) {
    updateSession((current) => {
      const values = [...(current.setValues[exerciseId] ?? [])];
      values[setIndex] = { ...values[setIndex], ...patch };
      return {
        ...current,
        setValues: { ...current.setValues, [exerciseId]: values },
      };
    });
  }

  function announceImprovement(
    exerciseId: string,
    setIndex: number,
    value: ActiveSetValue,
  ) {
    const baseline =
      sessionRef.current?.baselineSetValues[exerciseId]?.[setIndex] ?? value;
    const gains = gainsForSet(value, baseline, weightUnit);
    if (!gains.repsGain && !gains.weightGainKg) return;
    improvementSequence.current += 1;
    setImprovement({
      exerciseId,
      setIndex,
      ...gains,
      sequence: improvementSequence.current,
    });
    emeraldFlash.value = withSequence(
      withTiming(1, { duration: 120 }),
      withDelay(520, withTiming(0, { duration: 420 })),
    );
    if (improvementTimer.current) clearTimeout(improvementTimer.current);
    improvementTimer.current = setTimeout(() => setImprovement(null), 1400);
    hapticSuccess();
  }

  function changeReps(exerciseId: string, setIndex: number, reps: number) {
    const safeReps = Math.max(0, Math.min(999, Math.round(reps)));
    const currentSession = sessionRef.current;
    const currentValue = currentSession?.setValues[exerciseId]?.[setIndex] ?? {
      reps: 0,
      weightKg: null,
    };
    const previous = currentValue.reps;
    const baseline =
      currentSession?.baselineSetValues[exerciseId]?.[setIndex]?.reps ??
      previous;
    updateSetValue(exerciseId, setIndex, { reps: safeReps });
    const gain = safeReps - baseline;
    if (safeReps > previous && gain > 0)
      announceImprovement(exerciseId, setIndex, {
        ...currentValue,
        reps: safeReps,
      });
  }

  function changeWeight(
    exerciseId: string,
    setIndex: number,
    displayValue: number,
  ) {
    // The persisted limit is 5000 kg, not 5000 of the selected display unit.
    const safeValue = Number.isFinite(displayValue)
      ? Math.max(0, Math.min(5000, toKg(displayValue, weightUnit)))
      : 0;
    const nextWeightKg = safeValue > 0 ? safeValue : null;
    const currentSession = sessionRef.current;
    const currentValue = currentSession?.setValues[exerciseId]?.[setIndex] ?? {
      reps: 0,
      weightKg: null,
    };
    const previousWeightKg = currentValue.weightKg ?? 0;
    const baselineWeightKg =
      currentSession?.baselineSetValues[exerciseId]?.[setIndex]?.weightKg ?? 0;
    updateSetValue(exerciseId, setIndex, { weightKg: nextWeightKg });
    if (
      weightGainInKg(nextWeightKg, previousWeightKg, weightUnit) > 0 &&
      weightGainInKg(nextWeightKg, baselineWeightKg, weightUnit) > 0
    ) {
      announceImprovement(exerciseId, setIndex, {
        ...currentValue,
        weightKg: nextWeightKg,
      });
    }
  }

  function adjustReps(exerciseId: string, setIndex: number, delta: number) {
    const current =
      sessionRef.current?.setValues[exerciseId]?.[setIndex]?.reps ?? 0;
    changeReps(exerciseId, setIndex, current + delta);
  }

  function adjustWeight(exerciseId: string, setIndex: number, delta: number) {
    const weightKg =
      sessionRef.current?.setValues[exerciseId]?.[setIndex]?.weightKg ?? 0;
    const displayed = weightUnit === "lbs" ? weightKg * 2.20462 : weightKg;
    changeWeight(
      exerciseId,
      setIndex,
      Number(Math.max(0, displayed + delta).toFixed(2)),
    );
  }

  function addSet(exerciseId: string) {
    updateSession((current) => {
      const values = [...(current.setValues[exerciseId] ?? [])];
      if (values.length >= 20) return current;
      const nextValue = { ...(values.at(-1) ?? { reps: 10, weightKg: null }) };
      return {
        ...current,
        setValues: {
          ...current.setValues,
          [exerciseId]: [...values, nextValue],
        },
        baselineSetValues: {
          ...current.baselineSetValues,
          [exerciseId]: [
            ...(current.baselineSetValues[exerciseId] ?? []),
            { ...nextValue },
          ],
        },
        completedSets: {
          ...current.completedSets,
          [exerciseId]: [...(current.completedSets[exerciseId] ?? []), false],
        },
      };
    });
    hapticTap();
  }

  function removeSet(exerciseId: string) {
    updateSession((current) => {
      if ((current.setValues[exerciseId]?.length ?? 0) <= 1) return current;
      return {
        ...current,
        setValues: {
          ...current.setValues,
          [exerciseId]: current.setValues[exerciseId].slice(0, -1),
        },
        baselineSetValues: {
          ...current.baselineSetValues,
          [exerciseId]: (current.baselineSetValues[exerciseId] ?? []).slice(
            0,
            -1,
          ),
        },
        completedSets: {
          ...current.completedSets,
          [exerciseId]: (current.completedSets[exerciseId] ?? []).slice(0, -1),
        },
      };
    });
    hapticTap();
  }

  function toggleExerciseSkipped(exerciseId: string) {
    updateSession((current) => {
      const skipped = !current.skippedExercises[exerciseId];
      return {
        ...current,
        skippedExercises: {
          ...current.skippedExercises,
          [exerciseId]: skipped,
        },
      };
    });
    hapticSelection();
  }

  function toggleSet(exerciseId: string, setIndex: number) {
    const currentSession = sessionRef.current;
    if (
      !currentSession ||
      finishingRef.current ||
      abortingRef.current ||
      dataGeneration.current !== getWorkoutDataGeneration() ||
      currentSession.skippedExercises[exerciseId]
    )
      return;
    hapticTap();
    const willBeChecked = !(
      currentSession.completedSets[exerciseId]?.[setIndex] ?? false
    );
    updateSession((current) => {
      const checks = [...(current.completedSets[exerciseId] ?? [])];
      checks[setIndex] = !checks[setIndex];
      return {
        ...current,
        completedSets: { ...current.completedSets, [exerciseId]: checks },
      };
    });
    if (willBeChecked) {
      const key = `${exerciseId}:${setIndex}`;
      if (!rewardedSets.current.has(key)) {
        const event = feedbackForCompletedSet(
          currentSession,
          exerciseId,
          setIndex,
          weightUnit,
          previousSetCounts.current[exerciseId],
        );
        if (event) {
          rewardedSets.current.add(key);
          void playAppSound(event, feedbackSettingsRef.current);
        }
      }
      if (feedbackSettingsRef.current.restTimerEnabled)
        runRest(currentSession.restSeconds);
    }
  }

  function runRest(seconds: number) {
    if (
      !feedbackSettingsRef.current.restTimerEnabled ||
      dataGeneration.current !== getWorkoutDataGeneration() ||
      !sessionRef.current ||
      finishingRef.current ||
      abortingRef.current
    )
      return;
    const duration = Math.max(1, Math.min(600, Math.round(seconds)));
    const restEndsAt = new Date(Date.now() + duration * 1000).toISOString();
    const next = {
      ...sessionRef.current,
      restRemaining: duration,
      restEndsAt,
    };
    setRestDisplayRemaining(duration);
    setTimerRunning(true);
    updateSession(() => next);
    syncCurrentRestReminder(next);
  }

  function syncCurrentRestReminder(current: ActiveSession) {
    if (current.restEndsAt) {
      void syncRestTimerNotification({
        endsAt: current.restEndsAt,
        sessionId: `${current.workoutId}:${current.startedAt}`,
        settings: {
          ...feedbackSettingsRef.current,
          restSeconds: current.restSeconds,
          weightUnit,
        },
        language,
      });
    } else {
      void cancelRestTimerNotification();
    }
  }

  function extendRest() {
    const current = sessionRef.current;
    if (
      !current ||
      !feedbackSettingsRef.current.restTimerEnabled ||
      dataGeneration.current !== getWorkoutDataGeneration() ||
      finishingRef.current ||
      abortingRef.current
    )
      return;
    const now = Date.now();
    const previousEnd = Date.parse(current.restEndsAt ?? "");
    const running = Number.isFinite(previousEnd) && previousEnd > now;
    const remaining = running
      ? (previousEnd - now) / 1000
      : current.restEndsAt
        ? 0
        : Math.max(0, Math.min(600, current.restRemaining));
    if (remaining >= 600) return;
    // Keep sub-second precision for a running pause. A paused/finished pause
    // only prepares more time; +30 never changes the user's default or starts it.
    const restEndsAt = running
      ? new Date(Math.min(previousEnd + 30_000, now + 600_000)).toISOString()
      : undefined;
    const restRemaining = restEndsAt
      ? restSecondsRemaining(restEndsAt, now)
      : Math.min(600, remaining + 30);
    const next = { ...current, restRemaining, restEndsAt };
    updateSession(() => next);
    setRestDisplayRemaining(restRemaining);
    setTimerRunning(running);
    // Invalidate the old foreground/OS deadline synchronously, before a React
    // effect or a queued old timer tick can announce the superseded pause.
    syncCurrentRestReminder(next);
    hapticTap();
  }

  function startRest() {
    const currentSession = sessionRef.current;
    if (!currentSession) return;
    hapticTap();
    runRest(currentSession.restSeconds);
  }

  function pauseRest() {
    const currentSession = sessionRef.current;
    if (
      !currentSession ||
      !feedbackSettingsRef.current.restTimerEnabled ||
      dataGeneration.current !== getWorkoutDataGeneration() ||
      finishingRef.current ||
      abortingRef.current
    )
      return;
    hapticTap();
    const remaining = restSecondsRemaining(currentSession.restEndsAt);
    setTimerRunning(false);
    setRestDisplayRemaining(remaining);
    updateSession((current) => ({
      ...current,
      restRemaining: remaining,
      restEndsAt: undefined,
    }));
    void cancelRestTimerNotification();
  }

  function resumeRest() {
    const currentSession = sessionRef.current;
    if (!currentSession) return;
    hapticTap();
    // Read the synchronous session snapshot so a rapid +30 tap followed by Play
    // cannot start a stale duration from the previous React render.
    runRest(currentSession.restRemaining || currentSession.restSeconds);
  }

  function resetRest() {
    if (
      !sessionRef.current ||
      !feedbackSettingsRef.current.restTimerEnabled ||
      dataGeneration.current !== getWorkoutDataGeneration() ||
      finishingRef.current ||
      abortingRef.current
    )
      return;
    hapticSelection();
    setTimerRunning(false);
    setRestDisplayRemaining(0);
    updateSession((current) => ({
      ...current,
      restRemaining: 0,
      restEndsAt: undefined,
    }));
    void cancelRestTimerNotification();
  }

  function openEffortPrompt() {
    if (!sessionRef.current || finishingRef.current || abortingRef.current)
      return;
    const requestedAt = Date.now();
    finishRequestedAtRef.current = requestedAt;
    const current = sessionRef.current;
    if (current) {
      setWorkoutElapsedSeconds(
        calculateRunningWorkoutSeconds(current.startedAt, requestedAt),
      );
    }
    setEffortPromptVisible(true);
  }

  function closeEffortPrompt() {
    if (finishingRef.current) return;
    setEffortPromptVisible(false);
    finishRequestedAtRef.current = null;
  }

  function confirmAbortWorkout() {
    if (aborting || finishing) return;
    hapticWarning();
    Alert.alert(
      t("Training abbrechen?", "Cancel workout?", "Przerwać trening?"),
      t(
        "Die laufende Trainingseinheit wird verworfen. Änderungen aus diesem Training erscheinen nicht in deiner Historie und verändern deinen Trainingsplan nicht.",
        "The active workout will be discarded. Changes from this session will not appear in your history or modify your workout plan.",
        "Bieżący trening zostanie odrzucony. Zmiany z tej sesji nie pojawią się w historii ani nie zmienią planu treningowego.",
      ),
      [
        {
          text: t("Weiter trainieren", "Keep training", "Kontynuuj trening"),
          style: "cancel",
        },
        {
          text: t("Training abbrechen", "Cancel workout", "Przerwij trening"),
          style: "destructive",
          onPress: () => void abortWorkout(),
        },
      ],
    );
  }

  async function abortWorkout() {
    if (
      !sessionRef.current ||
      abortingRef.current ||
      finishingRef.current ||
      !viewActive.current
    )
      return;
    const activeSession = sessionRef.current;
    const expectedGeneration = dataGeneration.current;
    const expectedView = viewGeneration.current;
    const canPresentResult = () =>
      viewActive.current && viewGeneration.current === expectedView;
    abortingRef.current = true;
    setAborting(true);
    finishRequestedAtRef.current = Date.now();
    setTimerRunning(false);
    try {
      await clearActiveSession(activeSession, expectedGeneration);
      void cancelRestTimerNotification();
      sessionRef.current = null;
      setSession(null);
      if (!canPresentResult()) {
        // If this covered route is revisited, offer its existing safe exit
        // instead of leaving a spinner for a session that has been discarded.
        setLoadIssue("failed");
        return;
      }
      hapticSuccess();
      router.replace("/");
    } catch (error) {
      if (
        error instanceof WorkoutDataChangedError ||
        error instanceof ActiveSessionChangedError
      ) {
        sessionRef.current = null;
        setLoadIssue("failed");
        return;
      }
      // A tap can arrive before the last input's persistence effect. If removal
      // fails, preserve that current snapshot rather than only an older save.
      await saveActiveSession(activeSession, expectedGeneration).catch(
        () => undefined,
      );
      finishRequestedAtRef.current = null;
      const activeRestEnd = sessionRef.current?.restEndsAt;
      if (activeRestEnd && restSecondsRemaining(activeRestEnd) > 0) {
        setRestDisplayRemaining(restSecondsRemaining(activeRestEnd));
        setTimerRunning(true);
      }
      if (!canPresentResult()) return;
      hapticWarning();
      Alert.alert(
        t(
          "Training nicht abgebrochen",
          "Workout not cancelled",
          "Nie przerwano treningu",
        ),
        t(
          "Die laufende Einheit bleibt geöffnet. Bitte versuche es erneut.",
          "The active session remains open. Please try again.",
          "Bieżąca sesja pozostaje otwarta. Spróbuj ponownie.",
        ),
      );
    } finally {
      abortingRef.current = false;
      setAborting(false);
    }
  }

  function finish() {
    const current = sessionRef.current;
    if (!workout || !current || finishingRef.current || abortingRef.current)
      return;
    hapticAction();
    // Native set/skip taps can precede React's next render. The confirmation
    // must describe the same current snapshot that completion will save.
    const missing = Object.entries(current.setValues).reduce(
      (sum, [exerciseId, values]) =>
        current.skippedExercises[exerciseId]
          ? sum
          : sum +
            values.filter(
              (_, index) => !current.completedSets[exerciseId]?.[index],
            ).length,
      0,
    );
    if (missing > 0) {
      Alert.alert(
        t("Workout noch nicht fertig", "Workout is not finished yet"),
        t(
          `Hake noch ${missing} ${missing === 1 ? "Satz" : "Sätze"} ab oder beende das Workout trotzdem.`,
          `Complete ${missing} more ${missing === 1 ? "set" : "sets"}, or finish the workout anyway.`,
          `Oznacz jeszcze ${missing} ${missing === 1 ? "serię" : "serie"} lub zakończ trening mimo to.`,
        ),
        [
          { text: t("Weiter trainieren", "Keep training"), style: "cancel" },
          {
            text: t("Trotzdem beenden", "Finish anyway"),
            onPress: openEffortPrompt,
          },
        ],
      );
      return;
    }
    openEffortPrompt();
  }

  async function completeWorkout(effort: WorkoutEffort) {
    const activeSession = sessionRef.current;
    const expectedGeneration = dataGeneration.current;
    if (
      !workout ||
      !activeSession ||
      finishingRef.current ||
      abortingRef.current
    )
      return;
    const hasInvalidCompletedSet = workout.exercises.some(
      (exercise) =>
        !activeSession.skippedExercises[exercise.id] &&
        (activeSession.setValues[exercise.id] ?? []).some(
          (value, index) =>
            activeSession.completedSets[exercise.id]?.[index] &&
            (!Number.isFinite(value.reps) || value.reps < 1),
        ),
    );
    if (hasInvalidCompletedSet) {
      closeEffortPrompt();
      Alert.alert(
        t("Wiederholungen prüfen", "Check repetitions", "Sprawdź powtórzenia"),
        t(
          "Ein abgehakter Satz braucht mindestens eine Wiederholung. Korrigiere den Wert oder entferne den Haken, bevor du das Training abschließt.",
          "A completed set needs at least one repetition. Correct the value or uncheck the set before finishing the workout.",
          "Ukończona seria wymaga co najmniej jednego powtórzenia. Popraw wartość lub odznacz serię przed zakończeniem treningu.",
        ),
      );
      return;
    }
    finishingRef.current = true;
    setFinishing(true);
    try {
      await saveActiveSession(activeSession, expectedGeneration);
      const completedAt = new Date(
        finishRequestedAtRef.current ?? Date.now(),
      ).toISOString();
      const [all, history] = await Promise.all([
        loadWorkouts(),
        loadWorkoutHistory(),
      ]);
      const historyExercises = workout.exercises
        .map((exercise) => {
          const skipped = Boolean(activeSession.skippedExercises[exercise.id]);
          if (skipped) {
            return {
              exerciseId: exercise.id,
              name: exercise.name,
              skipped: true,
              sets: [],
            };
          }
          const values = activeSession.setValues[exercise.id] ?? [];
          const previousSets = history.flatMap((entry) =>
            entry.exercises
              .filter(
                (item) =>
                  !item.skipped &&
                  (item.exerciseId === exercise.id ||
                    item.name.trim().toLocaleLowerCase("de-DE") ===
                      exercise.name.trim().toLocaleLowerCase("de-DE")),
              )
              // Older backups can still contain draft weights on unperformed
              // sets. They are not performances a new record must surpass.
              .flatMap((item) => item.sets.filter((set) => set.reps > 0)),
          );
          const bestReps = Math.max(0, ...previousSets.map((set) => set.reps));
          const bestWeightKg = Math.max(
            0,
            ...previousSets.map((set) => set.weightKg ?? 0),
          );
          const completedIndexes = values
            .map((_, setIndex) => setIndex)
            .filter(
              (setIndex) =>
                activeSession.completedSets[exercise.id]?.[setIndex],
            );
          const currentBestReps = Math.max(
            0,
            ...completedIndexes.map((setIndex) => values[setIndex].reps),
          );
          const currentBestWeightKg = Math.max(
            0,
            ...completedIndexes.map(
              (setIndex) => values[setIndex].weightKg ?? 0,
            ),
          );
          const repsBestIndex = completedIndexes.find(
            (setIndex) => values[setIndex].reps === currentBestReps,
          );
          const weightBestIndex = completedIndexes.find(
            (setIndex) =>
              (values[setIndex].weightKg ?? 0) === currentBestWeightKg,
          );
          return {
            exerciseId: exercise.id,
            name: exercise.name,
            skipped: undefined,
            sets: values.flatMap((value, setIndex) => {
              if (!activeSession.completedSets[exercise.id]?.[setIndex])
                return [];
              const baseline =
                activeSession.baselineSetValues[exercise.id]?.[setIndex] ??
                value;
              const gains = gainsForSet(value, baseline, weightUnit);
              return [
                {
                  setNumber: setIndex + 1,
                  reps: value.reps,
                  weightKg: value.weightKg ?? undefined,
                  repsGain: gains.repsGain || undefined,
                  weightGainKg: gains.weightGainKg || undefined,
                  repsPersonalBest:
                    setIndex === repsBestIndex && currentBestReps > bestReps,
                  weightPersonalBest:
                    setIndex === weightBestIndex &&
                    weightGainInKg(
                      currentBestWeightKg,
                      bestWeightKg,
                      weightUnit,
                    ) > 0,
                },
              ];
            }),
          };
        })
        .filter((exercise) => exercise.skipped || exercise.sets.length > 0);
      const completedHistorySets = historyExercises.flatMap(
        (exercise) => exercise.sets,
      );
      const durationSeconds = Math.max(
        1,
        calculateWorkoutDurationSeconds(activeSession.startedAt, completedAt),
      );
      const totalVolumeKg = completedHistorySets.reduce(
        (sum, set) => sum + set.reps * (set.weightKg ?? 0),
        0,
      );
      const improvementCount = completedHistorySets.filter(
        (set) => set.repsGain || set.weightGainKg,
      ).length;
      const personalBestCount = completedHistorySets.reduce(
        (sum, set) =>
          sum +
          Number(Boolean(set.repsPersonalBest)) +
          Number(Boolean(set.weightPersonalBest)),
        0,
      );
      const historyEntry: WorkoutHistoryEntry = {
        id: uid(),
        workoutId: workout.id,
        workoutTitle: workout.title,
        startedAt: activeSession.startedAt,
        completedAt,
        durationSeconds,
        totalVolumeKg,
        completedSetCount: completedHistorySets.length,
        improvementCount,
        personalBestCount,
        effort,
        exercises: historyExercises,
      };
      const updatedWorkouts = all.map((item) => {
        if (item.id !== workout.id) return item;
        return {
          ...item,
          completedAt,
          updatedAt: completedAt,
          exercises: item.exercises.map((exercise) => {
            if (activeSession.skippedExercises[exercise.id]) return exercise;
            const values =
              activeSession.setValues[exercise.id] ??
              setValuesForExercise(exercise);
            const completedValues = completedValuesForTemplate(
              exercise,
              values,
              activeSession.completedSets[exercise.id] ?? [],
            );
            return {
              ...exercise,
              sets: completedValues.length,
              reps: completedValues[0]?.reps ?? exercise.reps,
              repsPerSet: completedValues.map((value) => value.reps),
              weightKg: completedValues[0]?.weightKg ?? undefined,
              weightsPerSetKg: completedValues.map((value) => value.weightKg),
            };
          }),
        };
      });
      const completedWorkout = updatedWorkouts.find(
        (item) => item.id === workout.id,
      );
      if (!completedWorkout) throw new Error("workout-not-found");
      await finalizeCompletedWorkout(
        completedWorkout,
        historyEntry,
        expectedGeneration,
      );
      void cancelRestTimerNotification();
      sessionRef.current = null;
      setTimerRunning(false);
      setRestDisplayRemaining(0);
      finishRequestedAtRef.current = null;
      setEffortPromptVisible(false);
      setCompletionSummary({
        workoutTitle: workout.title,
        exerciseCount: historyExercises.filter(
          (exercise) => !exercise.skipped && exercise.sets.length > 0,
        ).length,
        skippedExerciseCount: historyExercises.filter(
          (exercise) => exercise.skipped,
        ).length,
        durationSeconds,
        completedSets: completedHistorySets.length,
        totalVolumeKg,
        improvementCount,
        personalBestCount,
        effort,
      });
      hapticSuccess();
      if (completedHistorySets.some((set) => set.reps > 0))
        void playAppSound("workoutComplete", feedbackSettingsRef.current);
    } catch (error) {
      if (
        error instanceof WorkoutDataChangedError ||
        error instanceof ActiveSessionChangedError
      ) {
        sessionRef.current = null;
        setLoadIssue("failed");
        return;
      }
      finishRequestedAtRef.current = null;
      setEffortPromptVisible(false);
      Alert.alert(
        t(
          "Training konnte nicht abgeschlossen werden",
          "Workout could not be completed",
          "Nie udało się zakończyć treningu",
        ),
        t(
          "Dein Training bleibt geöffnet. Bitte versuche das Speichern erneut.",
          "Your workout will remain open. Please try saving it again.",
          "Trening pozostanie otwarty. Spróbuj zapisać go ponownie.",
        ),
      );
    } finally {
      finishingRef.current = false;
      setFinishing(false);
    }
  }

  async function shareTrainingStory() {
    if (!completionSummary || !storyRef.current || sharingStoryRef.current)
      return;
    sharingStoryRef.current = true;
    setSharingStory(true);
    try {
      const { width, height } = trainingStoryCaptureSize(
        Platform.OS,
        PixelRatio.get(),
      );

      if (Platform.OS === "web") {
        const dataUri = await captureRef(storyRef.current, {
          format: "png",
          quality: 1,
          result: "data-uri",
          width,
          height,
        });
        const anchor = document.createElement("a");
        anchor.href = dataUri;
        anchor.download = "zaymax-training-story.png";
        anchor.click();
        hapticSuccess();
        return;
      }

      if (!(await Sharing.isAvailableAsync())) {
        throw new Error("sharing-unavailable");
      }
      const uri = await captureRef(storyRef.current, {
        format: "png",
        quality: 1,
        result: "tmpfile",
        width,
        height,
      });
      try {
        await Sharing.shareAsync(uri, {
          mimeType: "image/png",
          UTI: "public.png",
          dialogTitle: t(
            "Training teilen",
            "Share workout",
            "Udostępnij trening",
          ),
        });
      } finally {
        // The share target has finished reading. Release only this capture,
        // including cancellation/failure; never touch the user's saved copy.
        releaseCapture(uri);
      }
      hapticSuccess();
    } catch {
      hapticWarning();
      Alert.alert(
        t(
          "Story konnte nicht erstellt werden",
          "Story could not be created",
          "Nie udało się utworzyć relacji",
        ),
        t(
          "Bitte versuche es erneut. Dein gespeichertes Training bleibt erhalten.",
          "Please try again. Your saved workout remains available.",
          "Spróbuj ponownie. Zapisany trening pozostaje dostępny.",
        ),
      );
    } finally {
      sharingStoryRef.current = false;
      setSharingStory(false);
    }
  }

  if (loadIssue) {
    return (
      <ScreenContainer className="items-center justify-center px-7">
        <IconSymbol
          name="exclamationmark.triangle.fill"
          size={32}
          color={colors.muted}
        />
        <Text className="mt-4 text-center text-2xl font-semibold text-foreground">
          {loadIssue === "missing"
            ? t(
                "Workout nicht gefunden",
                "Workout not found",
                "Nie znaleziono treningu",
              )
            : t(
                "Training konnte nicht geladen werden",
                "Workout could not be loaded",
                "Nie udało się wczytać treningu",
              )}
        </Text>
        <Text className="mt-2 text-center text-sm leading-5 text-muted">
          {t(
            "Kehre zur Startseite zurück und öffne das Workout erneut.",
            "Return to the home screen and open the workout again.",
            "Wróć do ekranu głównego i ponownie otwórz trening.",
          )}
        </Text>
        <Pressable
          onPress={() => {
            hapticTap();
            router.replace("/");
          }}
          style={({ pressed }) => ({
            marginTop: 20,
            minWidth: 190,
            alignItems: "center",
            borderRadius: ZAYMAX_DESIGN.radius.round,
            borderCurve: "continuous",
            backgroundColor: ZAYMAX_DESIGN.colors.action,
            paddingVertical: 14,
            paddingHorizontal: 20,
            opacity: pressed ? 0.75 : 1,
          })}
        >
          <Text className="font-semibold text-background">
            {t("Zur Startseite", "Go to home", "Wróć do strony głównej")}
          </Text>
        </Pressable>
      </ScreenContainer>
    );
  }

  if (!workout || !session) {
    return (
      <ScreenContainer className="items-center justify-center">
        <Text className="text-muted">
          {t("Training wird geladen …", "Loading workout …")}
        </Text>
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer className="px-5" containerClassName="bg-background">
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
        automaticallyAdjustKeyboardInsets={Platform.OS === "ios"}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: restDockClearance }}
        scrollIndicatorInsets={{ bottom: restDockClearance }}
      >
        <View className="flex-row items-center pt-3 pb-6">
          <GlassButton
            accessibilityRole="button"
            accessibilityLabel={t("Zurück", "Back")}
            onPress={() => {
              hapticTap();
              if (router.canGoBack()) {
                router.back();
              } else {
                router.replace("/");
              }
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
                {t("AKTIVES TRAINING", "ACTIVE WORKOUT")}
              </Text>
            </View>
            <Text
              className="mt-1 text-foreground"
              style={ZAYMAX_DESIGN.typography.pageTitle}
            >
              {workout.title}
            </Text>
          </View>
          <View
            accessibilityLabel={t(
              `Trainingszeit ${formatWorkoutClock(workoutElapsedSeconds)}`,
              `Workout time ${formatWorkoutClock(workoutElapsedSeconds)}`,
              `Czas treningu ${formatWorkoutClock(workoutElapsedSeconds)}`,
            )}
            style={{
              minWidth: 88,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 7,
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: colors.border,
              borderRadius: ZAYMAX_DESIGN.radius.round,
              borderCurve: "continuous",
              backgroundColor: ZAYMAX_DESIGN.colors.surfaceSoft,
              paddingHorizontal: 10,
              paddingVertical: 8,
            }}
          >
            <IconSymbol name="timer" size={16} color={colors.foreground} />
            <View>
              <Text
                style={{
                  color: colors.muted,
                  fontSize: 10,
                  lineHeight: 14,
                  fontWeight: "600",
                  letterSpacing: 0.4,
                }}
              >
                {t("ZEIT", "TIME", "CZAS")}
              </Text>
              <Text
                style={{
                  marginTop: 1,
                  color: colors.foreground,
                  fontSize: 14,
                  fontWeight: "700",
                  fontVariant: ["tabular-nums"],
                }}
              >
                {formatWorkoutClock(workoutElapsedSeconds)}
              </Text>
            </View>
          </View>
        </View>

        <View
          className="bg-surface p-[18px]"
          style={{
            position: "relative",
            overflow: "hidden",
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: colors.border,
            borderRadius: ZAYMAX_DESIGN.radius.card,
            borderCurve: "continuous",
            backgroundColor: "transparent",
            ...ZAYMAX_DESIGN.shadow,
          }}
        >
          <GlassMaterial intensity={28} />
          <View
            className="flex-row items-end justify-between"
            style={{ flexWrap: "wrap", gap: 8 }}
          >
            <View>
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
              >
                <Text
                  className="text-muted"
                  style={ZAYMAX_DESIGN.typography.eyebrow}
                >
                  {t("FORTSCHRITT", "PROGRESS")}
                </Text>
                <Animated.View style={emeraldStyle} pointerEvents="none">
                  <GoldAccent variant="dot" />
                </Animated.View>
              </View>
              <Text className="mt-2 text-4xl font-semibold text-foreground">
                {completedCount}
                <Text className="text-base font-medium text-muted">
                  {" "}
                  / {totalSets}
                </Text>
              </Text>
            </View>
            {improvement ? (
              <View
                testID="active-progress-gains"
                style={{
                  flexDirection: "row",
                  flexWrap: "wrap",
                  width: stackedNumberFields ? "100%" : undefined,
                  maxWidth: "100%",
                  alignItems: "center",
                  gap: 9,
                  borderWidth: StyleSheet.hairlineWidth,
                  borderColor: colors.border,
                  backgroundColor: ZAYMAX_DESIGN.colors.surfaceSoft,
                  borderRadius: ZAYMAX_DESIGN.radius.round,
                  borderCurve: "continuous",
                  paddingHorizontal: 9,
                  paddingVertical: 6,
                }}
              >
                {improvement.repsGain ? (
                  <ProgressMark
                    icon="medal.fill"
                    value={`+${improvement.repsGain}`}
                    size={17}
                  />
                ) : null}
                {improvement.weightGainKg ? (
                  <ProgressMark
                    icon="dumbbell.fill"
                    value={`+${displayWeightGain(improvement.weightGainKg, weightUnit)}`}
                    size={17}
                  />
                ) : null}
              </View>
            ) : (
              <Text className="text-sm text-muted">
                {Math.round(progress)} %
              </Text>
            )}
          </View>
          <View className="mt-4 h-1.5 overflow-hidden rounded-full bg-background">
            <Animated.View
              style={[
                {
                  height: "100%",
                  backgroundColor:
                    progress === 100
                      ? ZAYMAX_DESIGN.colors.success
                      : colors.foreground,
                },
                progressStyle,
              ]}
            />
          </View>
        </View>

        <Text
          className="mt-8 text-foreground"
          style={ZAYMAX_DESIGN.typography.sectionTitle}
        >
          {t("Deine Sätze", "Your sets")}
        </Text>
        <Text className="mt-1 text-muted" style={ZAYMAX_DESIGN.typography.body}>
          {t(
            "Passe Satzanzahl, Wiederholungen und Gewicht direkt an.",
            "Adjust sets, repetitions and weight directly.",
          )}
        </Text>

        {workout.exercises.map((exercise, exerciseIndex) => {
          const values = session.setValues[exercise.id] ?? [];
          const checkedSets = session.completedSets[exercise.id] ?? [];
          const skipped = Boolean(session.skippedExercises[exercise.id]);
          return (
            <Animated.View
              key={exercise.id}
              entering={
                reduceMotion
                  ? undefined
                  : FadeInDown.delay(
                      Math.min(exerciseIndex * 35, 140),
                    ).duration(ZAYMAX_DESIGN.motion.standard)
              }
              layout={
                reduceMotion
                  ? undefined
                  : Layout.duration(ZAYMAX_DESIGN.motion.quick)
              }
              style={{
                marginTop: 12,
                padding: 16,
                position: "relative",
                overflow: "hidden",
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: skipped ? colors.muted : colors.border,
                borderRadius: ZAYMAX_DESIGN.radius.card,
                borderCurve: "continuous",
                backgroundColor: "transparent",
              }}
            >
              <GlassMaterial intensity={skipped ? 15 : 24} />
              <View className="flex-row items-center justify-between">
                <View className="flex-1 pr-3">
                  <Text
                    className="text-foreground"
                    style={ZAYMAX_DESIGN.typography.sectionTitle}
                  >
                    {exercise.name}
                  </Text>
                  <Text className="mt-1 text-sm text-muted">
                    {skipped
                      ? t("Übersprungen", "Skipped", "Pominięto")
                      : `${checkedSets.filter(Boolean).length}/${values.length} ${t(
                          "geschafft",
                          "completed",
                          "ukończono",
                        )}`}
                  </Text>
                </View>
                <View className="flex-row gap-2">
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t("Satz entfernen", "Remove set")}
                    hitSlop={3}
                    onPress={() => removeSet(exercise.id)}
                    disabled={skipped || values.length <= 1}
                    style={({ pressed }) => [
                      {
                        width: 38,
                        height: 38,
                        alignItems: "center",
                        justifyContent: "center",
                        borderRadius: ZAYMAX_DESIGN.radius.round,
                        borderCurve: "continuous",
                        borderWidth: StyleSheet.hairlineWidth,
                        borderColor: colors.border,
                        opacity:
                          skipped || values.length <= 1
                            ? 0.3
                            : pressed
                              ? 0.55
                              : 1,
                      },
                    ]}
                  >
                    <IconSymbol
                      name="minus"
                      size={20}
                      color={colors.foreground}
                    />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t("Satz hinzufügen", "Add set")}
                    hitSlop={3}
                    onPress={() => addSet(exercise.id)}
                    disabled={skipped || values.length >= 20}
                    style={({ pressed }) => [
                      {
                        width: 38,
                        height: 38,
                        alignItems: "center",
                        justifyContent: "center",
                        borderRadius: ZAYMAX_DESIGN.radius.round,
                        borderCurve: "continuous",
                        borderWidth: StyleSheet.hairlineWidth,
                        borderColor: ZAYMAX_DESIGN.colors.borderStrong,
                        opacity:
                          skipped || values.length >= 20
                            ? 0.3
                            : pressed
                              ? 0.55
                              : 1,
                      },
                    ]}
                  >
                    <IconSymbol
                      name="plus"
                      size={20}
                      color={colors.foreground}
                    />
                  </Pressable>
                </View>
              </View>

              <Pressable
                testID="active-skip-exercise"
                accessibilityRole="button"
                accessibilityState={{ selected: skipped }}
                aria-pressed={skipped}
                accessibilityLabel={
                  skipped
                    ? t(
                        "Übung heute doch trainieren",
                        "Train exercise today",
                        "Wykonaj ćwiczenie dzisiaj",
                      )
                    : t(
                        "Übung heute auslassen",
                        "Skip exercise today",
                        "Pomiń ćwiczenie dzisiaj",
                      )
                }
                onPress={() => toggleExerciseSkipped(exercise.id)}
                style={({ pressed }) => ({
                  minHeight: 44,
                  marginTop: 13,
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                  borderRadius: ZAYMAX_DESIGN.radius.round,
                  borderCurve: "continuous",
                  backgroundColor: skipped
                    ? ZAYMAX_DESIGN.colors.surfaceSoft
                    : "transparent",
                  opacity: pressed ? 0.6 : 1,
                })}
              >
                <IconSymbol
                  name={skipped ? "arrow.counterclockwise" : "chevron.right"}
                  size={18}
                  color={skipped ? colors.foreground : colors.muted}
                />
                <Text
                  style={{
                    ...ZAYMAX_DESIGN.typography.button,
                    color: skipped ? colors.foreground : colors.muted,
                    flexShrink: 1,
                    textAlign: "center",
                  }}
                >
                  {skipped
                    ? t("Doch trainieren", "Train it", "Wykonaj ćwiczenie")
                    : t("Heute auslassen", "Skip today", "Pomiń dzisiaj")}
                </Text>
              </Pressable>

              {skipped ? (
                <View
                  style={{
                    marginTop: 12,
                    borderRadius: ZAYMAX_DESIGN.radius.nested,
                    borderCurve: "continuous",
                    borderWidth: StyleSheet.hairlineWidth,
                    borderColor: colors.border,
                    backgroundColor: colors.background,
                    padding: 14,
                  }}
                >
                  <Text className="text-center text-sm font-bold text-muted">
                    {t(
                      "Diese Übung wird heute nicht gewertet und bleibt in deinem Workout erhalten.",
                      "This exercise will not count today and stays in your workout.",
                      "To ćwiczenie nie będzie dziś liczone i pozostanie w Twoim treningu.",
                    )}
                  </Text>
                </View>
              ) : null}

              <View
                className="mt-4 gap-2"
                style={{ display: skipped ? "none" : "flex" }}
              >
                {values.map((value, setIndex) => {
                  const checked = checkedSets[setIndex] ?? false;
                  const baseline =
                    session.baselineSetValues[exercise.id]?.[setIndex] ?? value;
                  const gains = gainsForSet(value, baseline, weightUnit);
                  const hasGain = gains.repsGain > 0 || gains.weightGainKg > 0;
                  const shownWeight =
                    value.weightKg === null
                      ? 0
                      : weightUnit === "lbs"
                        ? value.weightKg * 2.20462
                        : value.weightKg;
                  return (
                    <View
                      key={setIndex}
                      testID="active-set-surface"
                      style={{
                        position: "relative",
                        overflow: "hidden",
                        borderRadius: ZAYMAX_DESIGN.radius.nested,
                        borderCurve: "continuous",
                        borderWidth: StyleSheet.hairlineWidth,
                        borderColor: checked
                          ? ZAYMAX_DESIGN.colors.emeraldLine
                          : "transparent",
                        backgroundColor: checked
                          ? ZAYMAX_DESIGN.colors.successSoft
                          : colors.background,
                        padding: 12,
                      }}
                    >
                      {improvement?.exerciseId === exercise.id &&
                      improvement.setIndex === setIndex &&
                      improvement.repsGain > 0 &&
                      improvement.weightGainKg > 0 ? (
                        <EmeraldConfetti burst={improvement.sequence} />
                      ) : null}
                      <View
                        className="flex-row items-center"
                        style={{ flexWrap: "wrap", rowGap: 8 }}
                      >
                        <Pressable
                          accessibilityRole="checkbox"
                          hitSlop={5}
                          accessibilityState={{ checked }}
                          aria-checked={checked}
                          accessibilityLabel={t(
                            `Satz ${setIndex + 1} abhaken`,
                            `Complete set ${setIndex + 1}`,
                            `Oznacz serię ${setIndex + 1} jako ukończoną`,
                          )}
                          onPress={() => toggleSet(exercise.id, setIndex)}
                          style={({ pressed }) => [
                            {
                              width: 34,
                              height: 34,
                              alignItems: "center",
                              justifyContent: "center",
                              borderRadius: ZAYMAX_DESIGN.radius.round,
                              borderCurve: "continuous",
                              borderWidth: StyleSheet.hairlineWidth,
                              borderColor: checked
                                ? ZAYMAX_DESIGN.colors.success
                                : colors.muted,
                              backgroundColor: checked
                                ? ZAYMAX_DESIGN.colors.success
                                : "transparent",
                              opacity: pressed ? 0.65 : 1,
                            },
                          ]}
                        >
                          {checked ? (
                            <Text
                              style={{
                                color: colors.background,
                                fontWeight: "700",
                              }}
                            >
                              ✓
                            </Text>
                          ) : null}
                        </Pressable>
                        <Text
                          style={{
                            marginLeft: 11,
                            flex: 1,
                            fontSize: 12,
                            fontWeight: "600",
                            letterSpacing: 0.4,
                            color: colors.muted,
                          }}
                        >
                          {t("SATZ", "SET")}{" "}
                          {String(setIndex + 1).padStart(2, "0")}
                        </Text>
                        {hasGain ? (
                          <View
                            testID="active-set-gains"
                            style={{
                              flexDirection: "row",
                              flexWrap: "wrap",
                              width: stackedNumberFields ? "100%" : undefined,
                              maxWidth: "100%",
                              alignItems: "center",
                              gap: 7,
                              borderRadius: ZAYMAX_DESIGN.radius.round,
                              borderCurve: "continuous",
                              paddingHorizontal: 7,
                              paddingVertical: 4,
                            }}
                          >
                            {gains.repsGain ? (
                              <ProgressMark
                                icon="medal.fill"
                                value={`+${gains.repsGain}`}
                                size={15}
                              />
                            ) : null}
                            {gains.weightGainKg ? (
                              <ProgressMark
                                icon="dumbbell.fill"
                                value={`+${displayWeightGain(gains.weightGainKg, weightUnit)}`}
                                size={15}
                              />
                            ) : null}
                          </View>
                        ) : null}
                      </View>

                      <View
                        testID="active-set-fields"
                        style={{
                          marginTop: 12,
                          flexDirection: stackedNumberFields ? "column" : "row",
                          gap: 8,
                        }}
                      >
                        <NumberField
                          stacked={stackedNumberFields}
                          fieldId={`${exercise.id}:${setIndex}:reps`}
                          onInputFocusChange={onInputFocusChange}
                          label={t("Wiederholungen", "Repetitions")}
                          value={value.reps}
                          integer
                          colors={colors}
                          onDecrease={() =>
                            adjustReps(exercise.id, setIndex, -1)
                          }
                          onIncrease={() =>
                            adjustReps(exercise.id, setIndex, 1)
                          }
                          onChange={(nextValue) =>
                            changeReps(exercise.id, setIndex, nextValue)
                          }
                        />
                        <NumberField
                          stacked={stackedNumberFields}
                          fieldId={`${exercise.id}:${setIndex}:weight`}
                          onInputFocusChange={onInputFocusChange}
                          label={t(
                            `Gewicht (${weightUnit})`,
                            `Weight (${weightUnit})`,
                            `Ciężar (${weightUnit})`,
                          )}
                          value={shownWeight}
                          colors={colors}
                          onDecrease={() => {
                            const step = weightUnit === "kg" ? 0.5 : 1;
                            adjustWeight(exercise.id, setIndex, -step);
                          }}
                          onIncrease={() => {
                            const step = weightUnit === "kg" ? 0.5 : 1;
                            adjustWeight(exercise.id, setIndex, step);
                          }}
                          onChange={(nextValue) =>
                            changeWeight(exercise.id, setIndex, nextValue)
                          }
                        />
                      </View>
                      <Text
                        style={{
                          marginTop: 10,
                          ...ZAYMAX_DESIGN.typography.caption,
                          color: colors.muted,
                        }}
                      >
                        {t("Letztes Mal", "Last time")}: {baseline.reps}{" "}
                        {t("Wdh.", "reps")} ·{" "}
                        {baseline.weightKg
                          ? displayWeight(baseline.weightKg, weightUnit)
                          : t("ohne Gewicht", "no weight")}
                      </Text>
                    </View>
                  );
                })}
              </View>

              {feedbackSettings.restTimerEnabled && (
                <Pressable
                  onPress={startRest}
                  style={({ pressed }) => [
                    {
                      marginTop: 13,
                      alignSelf: "flex-start",
                      display: skipped ? "none" : "flex",
                      opacity: pressed ? 0.55 : 1,
                    },
                  ]}
                >
                  <Text className="text-sm font-semibold text-muted">
                    {t("Pause starten", "Start rest")}
                  </Text>
                </Pressable>
              )}
            </Animated.View>
          );
        })}

        <MotionPressable
          accessibilityRole="button"
          onPress={finish}
          disabled={aborting || finishing}
          style={({ pressed }) => [
            {
              marginTop: 20,
              borderRadius: ZAYMAX_DESIGN.radius.round,
              borderCurve: "continuous",
              backgroundColor: ZAYMAX_DESIGN.colors.action,
              paddingVertical: 16,
              opacity: aborting || finishing ? 0.4 : pressed ? 0.8 : 1,
            },
          ]}
        >
          <Text
            className="text-center text-background"
            style={ZAYMAX_DESIGN.typography.button}
          >
            {t("Workout beenden", "Finish workout")}
          </Text>
        </MotionPressable>

        <MotionPressable
          accessibilityRole="button"
          accessibilityLabel={t(
            "Training ohne Speichern abbrechen",
            "Cancel workout without saving",
            "Przerwij trening bez zapisywania",
          )}
          disabled={aborting || finishing}
          onPress={confirmAbortWorkout}
          style={({ pressed }) => [
            {
              marginTop: 10,
              borderRadius: ZAYMAX_DESIGN.radius.round,
              borderCurve: "continuous",
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: colors.border,
              backgroundColor: colors.surface,
              paddingVertical: 14,
              opacity: aborting || finishing ? 0.4 : pressed ? 0.62 : 1,
            },
          ]}
        >
          <Text
            className="text-center text-muted"
            style={ZAYMAX_DESIGN.typography.button}
          >
            {aborting
              ? t("Wird abgebrochen …", "Cancelling …", "Przerywanie …")
              : t("Training abbrechen", "Cancel workout", "Przerwij trening")}
          </Text>
        </MotionPressable>
      </ScrollView>

      {feedbackSettings.restTimerEnabled &&
        !effortPromptVisible &&
        !completionSummary &&
        !sharePreviewVisible && (
          <WorkoutRestDock
            hidden={editingNumbers}
            bottom={restDockBottom}
            height={restDockHeight}
            onHeightChange={setRestDockHeight}
          >
            <WorkoutRestTimer
              time={timerText}
              running={timerRunning}
              disabled={aborting || finishing}
              extendDisabled={restDisplayRemaining >= 600}
              onExtend={extendRest}
              onToggle={() => {
                if (sessionRef.current?.restEndsAt) pauseRest();
                else resumeRest();
              }}
              onReset={resetRest}
            />
          </WorkoutRestDock>
        )}

      <Modal
        visible={effortPromptVisible}
        transparent
        animationType="fade"
        onRequestClose={closeEffortPrompt}
      >
        <ScrollView
          showsVerticalScrollIndicator={false}
          style={{ flex: 1, backgroundColor: ZAYMAX_DESIGN.colors.overlay }}
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: "center",
            paddingHorizontal: 22,
            paddingTop: Math.max(insets.top, 22),
            paddingBottom: Math.max(insets.bottom, 22),
          }}
        >
          <View
            style={{
              position: "relative",
              overflow: "hidden",
              borderRadius: ZAYMAX_DESIGN.radius.hero,
              borderCurve: "continuous",
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: colors.border,
              backgroundColor: "transparent",
              padding: 20,
              ...ZAYMAX_DESIGN.shadow,
            }}
          >
            <GlassMaterial
              raised
              intensity={34}
              radius={ZAYMAX_DESIGN.radius.hero}
            />
            <Text
              className="text-muted"
              style={ZAYMAX_DESIGN.typography.eyebrow}
            >
              {t("TRAINING ABGESCHLOSSEN", "WORKOUT COMPLETED")}
            </Text>
            <Text
              className="mt-2 text-foreground"
              style={ZAYMAX_DESIGN.typography.pageTitle}
            >
              {t("Wie war’s?", "How was it?")}
            </Text>
            <Text className="mt-2 text-sm leading-5 text-muted">
              {t(
                "Deine Antwort wird in der Historie gespeichert.",
                "Your answer will be saved in your history.",
              )}
            </Text>
            <View className="mt-5 gap-2">
              {EFFORT_OPTIONS.map((option) => (
                <Pressable
                  key={option.value}
                  testID="workout-effort-option"
                  disabled={finishing}
                  onPress={() => {
                    hapticSelection();
                    void completeWorkout(option.value);
                  }}
                  style={({ pressed }) => [
                    {
                      minHeight: 56,
                      flexDirection: "row",
                      flexWrap: "wrap",
                      alignItems: "center",
                      justifyContent: "space-between",
                      columnGap: 10,
                      rowGap: 4,
                      borderRadius: ZAYMAX_DESIGN.radius.nested,
                      borderCurve: "continuous",
                      borderWidth: StyleSheet.hairlineWidth,
                      borderColor: colors.border,
                      backgroundColor: ZAYMAX_DESIGN.colors.surfaceSoft,
                      paddingHorizontal: 15,
                      paddingVertical: 10,
                      opacity: finishing ? 0.45 : pressed ? 0.65 : 1,
                    },
                  ]}
                >
                  <Text
                    className="font-bold text-foreground"
                    style={{ flexShrink: 1, maxWidth: "100%" }}
                  >
                    {t(option.deLabel, option.enLabel, option.plLabel)}
                  </Text>
                  <Text
                    className="text-sm text-muted"
                    style={{ flexShrink: 1, maxWidth: "100%" }}
                  >
                    {t(option.deDetail, option.enDetail, option.plDetail)}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Pressable
              disabled={finishing}
              onPress={() => {
                hapticTap();
                closeEffortPrompt();
              }}
              style={({ pressed }) => [
                {
                  marginTop: 14,
                  paddingVertical: 11,
                  opacity: finishing ? 0.35 : pressed ? 0.55 : 1,
                },
              ]}
            >
              <Text className="text-center text-sm font-semibold text-muted">
                {finishing
                  ? t("Wird gespeichert …", "Saving …")
                  : t("Zurück zum Training", "Back to workout")}
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </Modal>

      <Modal
        visible={Boolean(completionSummary) && !sharePreviewVisible}
        transparent
        animationType={reduceMotion ? "none" : "fade"}
        onRequestClose={() => {}}
      >
        <ScrollView
          showsVerticalScrollIndicator={false}
          style={{ flex: 1, backgroundColor: ZAYMAX_DESIGN.colors.overlay }}
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: "center",
            paddingHorizontal: 22,
            paddingTop: Math.max(insets.top, 22),
            paddingBottom: Math.max(insets.bottom, 22),
          }}
        >
          {completionSummary ? (
            <View
              style={{
                position: "relative",
                overflow: "hidden",
                borderRadius: ZAYMAX_DESIGN.radius.hero,
                borderCurve: "continuous",
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: colors.border,
                backgroundColor: "transparent",
                padding: 20,
                ...ZAYMAX_DESIGN.shadow,
              }}
            >
              <GlassMaterial
                raised
                intensity={34}
                radius={ZAYMAX_DESIGN.radius.hero}
              />
              <Text
                className="text-muted"
                style={ZAYMAX_DESIGN.typography.eyebrow}
              >
                {t("WORKOUT GESPEICHERT", "WORKOUT SAVED")}
              </Text>
              <Text
                className="mt-2 text-foreground"
                style={ZAYMAX_DESIGN.typography.pageTitle}
              >
                {t("Stark abgeschlossen.", "Strong finish.")}
              </Text>
              <Text
                testID="workout-summary-title"
                className="mt-3 text-foreground"
                style={{
                  ...ZAYMAX_DESIGN.typography.body,
                  fontWeight: "500",
                  flexShrink: 1,
                }}
              >
                {completionSummary.workoutTitle}
              </Text>
              <Text className="mt-2 text-sm text-muted">
                {t("Gefühl", "Feeling")} ·{" "}
                {EFFORT_OPTIONS.find(
                  (option) => option.value === completionSummary.effort,
                )
                  ? t(
                      EFFORT_OPTIONS.find(
                        (option) => option.value === completionSummary.effort,
                      )!.deLabel,
                      EFFORT_OPTIONS.find(
                        (option) => option.value === completionSummary.effort,
                      )!.enLabel,
                      EFFORT_OPTIONS.find(
                        (option) => option.value === completionSummary.effort,
                      )!.plLabel,
                    )
                  : ""}
              </Text>
              <View
                testID="workout-summary-results"
                style={{
                  marginTop: 20,
                  borderRadius: ZAYMAX_DESIGN.radius.nested,
                  borderCurve: "continuous",
                  backgroundColor: ZAYMAX_DESIGN.colors.surfaceSoft,
                  padding: 14,
                }}
              >
                <View
                  style={{ flexDirection: "row", flexWrap: "wrap", gap: 16 }}
                >
                  <SummaryMetric
                    label={t("Dauer", "Duration")}
                    value={formatWorkoutDuration(
                      completionSummary.durationSeconds,
                      language,
                    )}
                    colors={colors}
                  />
                  <SummaryMetric
                    label={t("Sätze", "Sets")}
                    value={String(completionSummary.completedSets)}
                    colors={colors}
                  />
                  <SummaryMetric
                    label={t("Volumen", "Volume")}
                    value={formatVolume(
                      completionSummary.totalVolumeKg,
                      weightUnit,
                    )}
                    colors={colors}
                    wide
                  />
                </View>
                <View
                  testID="workout-summary-achievements"
                  style={{
                    marginTop: 18,
                    paddingTop: 16,
                    borderTopWidth: StyleSheet.hairlineWidth,
                    borderTopColor: colors.border,
                    flexDirection: "row",
                    flexWrap: "wrap",
                    gap: 16,
                  }}
                >
                  <SummaryMetric
                    label={t("Sätze verbessert", "Sets improved")}
                    value={String(completionSummary.improvementCount)}
                    colors={colors}
                    accent={completionSummary.improvementCount > 0}
                    secondary
                  />
                  <SummaryMetric
                    label={t("Neue Übungsrekorde", "New exercise records")}
                    value={String(completionSummary.personalBestCount)}
                    colors={colors}
                    accent={completionSummary.personalBestCount > 0}
                    secondary
                  />
                </View>
                <Text
                  className="mt-4 text-muted"
                  style={ZAYMAX_DESIGN.typography.caption}
                >
                  {t(
                    "Sätze verbessert: mehr Wiederholungen oder Gewicht als beim letzten Training.",
                    "Sets improved: more repetitions or weight than in your last workout.",
                  )}
                </Text>
                <Text
                  className="mt-1 text-muted"
                  style={ZAYMAX_DESIGN.typography.caption}
                >
                  {t(
                    "Neue Übungsrekorde: dein bisher höchster Wert bei Wiederholungen oder Gewicht.",
                    "New exercise records: your highest repetition or weight value so far.",
                  )}
                </Text>
              </View>
              <View style={{ marginTop: 12 }}>
                <TrainingStreak chooseDays={false} />
              </View>
              <Pressable
                testID="workout-summary-share"
                accessibilityLabel={t(
                  "Training als Story teilen",
                  "Share workout as a story",
                  "Udostępnij trening jako relację",
                )}
                onPress={() => {
                  hapticTap();
                  setSharePreviewVisible(true);
                }}
                style={({ pressed }) => ({
                  minHeight: 50,
                  marginTop: 18,
                  paddingHorizontal: 14,
                  paddingVertical: 12,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 9,
                  borderRadius: ZAYMAX_DESIGN.radius.round,
                  borderCurve: "continuous",
                  borderWidth: StyleSheet.hairlineWidth,
                  borderColor: ZAYMAX_DESIGN.colors.borderStrong,
                  backgroundColor: ZAYMAX_DESIGN.colors.surfaceRaised,
                  opacity: pressed ? 0.65 : 1,
                })}
              >
                <IconSymbol
                  name="square.and.arrow.up"
                  size={19}
                  color={colors.foreground}
                />
                <Text
                  className="text-foreground"
                  style={{
                    ...ZAYMAX_DESIGN.typography.button,
                    flexShrink: 1,
                    textAlign: "center",
                  }}
                >
                  {t("Training teilen", "Share workout", "Udostępnij trening")}
                </Text>
              </Pressable>
              <Pressable
                testID="workout-summary-close"
                accessibilityLabel={t(
                  "Zusammenfassung schließen",
                  "Close summary",
                )}
                onPress={() => {
                  hapticTap();
                  router.replace("/");
                }}
                style={({ pressed }) => [
                  {
                    marginTop: 10,
                    borderRadius: ZAYMAX_DESIGN.radius.round,
                    borderCurve: "continuous",
                    backgroundColor: ZAYMAX_DESIGN.colors.action,
                    minHeight: 50,
                    paddingHorizontal: 14,
                    paddingVertical: 15,
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
              >
                <Text
                  className="text-center text-background"
                  style={ZAYMAX_DESIGN.typography.button}
                >
                  {t("Fertig", "Done")}
                </Text>
              </Pressable>
            </View>
          ) : null}
        </ScrollView>
      </Modal>

      <Modal
        visible={sharePreviewVisible && Boolean(completionSummary)}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!sharingStory) setSharePreviewVisible(false);
        }}
      >
        <ScrollView
          showsVerticalScrollIndicator={false}
          style={{ flex: 1, backgroundColor: ZAYMAX_DESIGN.colors.overlay }}
          contentContainerStyle={{
            flexGrow: 1,
            alignItems: "center",
            justifyContent: "center",
            paddingHorizontal: 18,
            paddingTop: insets.top + 18,
            paddingBottom: insets.bottom + 18,
          }}
        >
          {completionSummary ? (
            <View
              style={{
                position: "relative",
                overflow: "hidden",
                width: "100%",
                maxWidth: 390,
                borderRadius: ZAYMAX_DESIGN.radius.hero,
                borderCurve: "continuous",
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: colors.border,
                backgroundColor: "transparent",
                padding: 16,
                ...ZAYMAX_DESIGN.shadow,
              }}
            >
              <GlassMaterial
                raised
                intensity={34}
                radius={ZAYMAX_DESIGN.radius.hero}
              />
              <Text
                className="text-muted"
                style={ZAYMAX_DESIGN.typography.eyebrow}
              >
                {t("STORY-VORSCHAU", "STORY PREVIEW", "PODGLĄD RELACJI")}
              </Text>
              <View
                style={{
                  width: "100%",
                  maxWidth: 360,
                  marginTop: 13,
                  alignSelf: "center",
                  overflow: "hidden",
                  borderRadius: ZAYMAX_DESIGN.radius.nested,
                  borderCurve: "continuous",
                  borderWidth: StyleSheet.hairlineWidth,
                  borderColor: colors.border,
                }}
              >
                <TrainingStory
                  ref={storyRef}
                  data={completionSummary}
                  language={language}
                />
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t(
                  "Story jetzt teilen",
                  "Share story now",
                  "Udostępnij relację teraz",
                )}
                disabled={sharingStory}
                onPress={() => void shareTrainingStory()}
                style={({ pressed }) => ({
                  minHeight: 50,
                  paddingHorizontal: 12,
                  paddingVertical: 12,
                  marginTop: 14,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 9,
                  borderRadius: ZAYMAX_DESIGN.radius.round,
                  borderCurve: "continuous",
                  backgroundColor: ZAYMAX_DESIGN.colors.action,
                  opacity: sharingStory ? 0.45 : pressed ? 0.75 : 1,
                })}
              >
                <IconSymbol
                  name="square.and.arrow.up"
                  size={19}
                  color={colors.background}
                />
                <Text
                  className="text-background"
                  style={{
                    ...ZAYMAX_DESIGN.typography.button,
                    flex: 1,
                    minWidth: 0,
                    textAlign: "center",
                  }}
                >
                  {sharingStory
                    ? t(
                        "Bild wird erstellt …",
                        "Creating image …",
                        "Tworzenie obrazu …",
                      )
                    : t(
                        "App zum Teilen auswählen",
                        "Choose an app to share",
                        "Wybierz aplikację do udostępnienia",
                      )}
                </Text>
              </Pressable>
              <Pressable
                disabled={sharingStory}
                onPress={() => {
                  hapticTap();
                  setSharePreviewVisible(false);
                }}
                style={({ pressed }) => ({
                  minHeight: 42,
                  marginTop: 5,
                  alignItems: "center",
                  justifyContent: "center",
                  opacity: sharingStory ? 0.3 : pressed ? 0.55 : 1,
                })}
              >
                <Text className="text-sm font-bold text-muted">
                  {t("Zurück", "Back", "Wróć")}
                </Text>
              </Pressable>
            </View>
          ) : null}
        </ScrollView>
      </Modal>
    </ScreenContainer>
  );
}

function formatVolume(volumeKg: number, unit: WeightUnit) {
  const value = unit === "lbs" ? volumeKg * 2.20462 : volumeKg;
  return `${Number(value.toFixed(2))} ${unit}`;
}

function SummaryMetric({
  label,
  value,
  colors,
  wide = false,
  accent = false,
  secondary = false,
}: {
  label: string;
  value: string;
  colors: any;
  wide?: boolean;
  accent?: boolean;
  secondary?: boolean;
}) {
  const { fontScale } = useWindowDimensions();
  return (
    <View
      testID="workout-summary-metric"
      style={{
        flexBasis: wide || fontScale > 1.3 ? "100%" : "46%",
        flexGrow: 1,
        minWidth: 0,
        maxWidth: "100%",
      }}
    >
      <Text
        style={{
          fontSize: 12,
          fontWeight: "500",
          lineHeight: 17,
          color: colors.muted,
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
          testID={
            secondary
              ? "workout-summary-detail-value"
              : "workout-summary-primary-value"
          }
          style={{
            fontSize: secondary ? 18 : 26,
            lineHeight: secondary ? 24 : 32,
            fontWeight: "600",
            fontVariant: ["tabular-nums"],
            color: colors.foreground,
            flexShrink: 1,
          }}
        >
          {value}
        </Text>
        {accent ? <GoldAccent variant="dot" /> : null}
      </View>
    </View>
  );
}

function ProgressMark({
  icon,
  value,
  size,
}: {
  icon: "medal.fill" | "dumbbell.fill";
  value: string;
  size: number;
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
      <IconSymbol name={icon} size={size} color={PROGRESS_GOLD} />
      <Text
        style={{
          marginLeft: 4,
          flexShrink: 1,
          color: PROGRESS_GOLD,
          fontSize: 12,
          fontWeight: "600",
        }}
      >
        {value}
      </Text>
    </View>
  );
}

const CONFETTI_PIECES = [
  { x: -76, y: 46, rotate: -105 },
  { x: -54, y: 64, rotate: 80 },
  { x: -31, y: 40, rotate: -55 },
  { x: -10, y: 70, rotate: 120 },
  { x: 18, y: 48, rotate: -90 },
  { x: 40, y: 67, rotate: 65 },
  { x: 62, y: 43, rotate: -125 },
  { x: 82, y: 59, rotate: 100 },
] as const;

function EmeraldConfetti({ burst }: { burst: number }) {
  return (
    <View
      style={[StyleSheet.absoluteFill, { pointerEvents: "none", zIndex: 2 }]}
    >
      {CONFETTI_PIECES.map((piece, index) => (
        <ConfettiPiece key={`${burst}-${index}`} index={index} {...piece} />
      ))}
    </View>
  );
}

function ConfettiPiece({
  index,
  x,
  y,
  rotate,
}: {
  index: number;
  x: number;
  y: number;
  rotate: number;
}) {
  const travel = useSharedValue(0);
  useEffect(() => {
    travel.value = 0;
    travel.value = withDelay(index * 18, withTiming(1, { duration: 720 }));
  }, [index, travel]);
  const style = useAnimatedStyle(() => ({
    opacity:
      travel.value < 0.18 ? travel.value * 5.5 : Math.max(0, 1 - travel.value),
    transform: [
      { translateX: x * travel.value },
      { translateY: y * travel.value },
      { rotate: `${rotate * travel.value}deg` },
    ],
  }));
  return (
    <Animated.View
      style={[
        {
          position: "absolute",
          top: 64,
          left: "50%",
          width: index % 2 ? 4 : 3,
          height: index % 2 ? 4 : 3,
          borderRadius: 999,
          backgroundColor:
            index % 2 ? ZAYMAX_DESIGN.colors.gold : ZAYMAX_DESIGN.colors.action,
        },
        style,
      ]}
    />
  );
}

function NumberField({
  stacked = false,
  fieldId,
  onInputFocusChange,
  label,
  value,
  integer = false,
  colors,
  onDecrease,
  onIncrease,
  onChange,
}: {
  stacked?: boolean;
  fieldId: string;
  onInputFocusChange: (fieldId: string, focused: boolean) => void;
  label: string;
  value: number;
  integer?: boolean;
  colors: any;
  onDecrease?: () => void;
  onIncrease?: () => void;
  onChange: (value: number) => void;
}) {
  const { language, t } = useLanguage();
  const formattedValue = integer
    ? String(Math.round(value))
    : value > 0
      ? String(Number(value.toFixed(2))).replace(
          ".",
          usesDecimalComma(language) ? "," : ".",
        )
      : "";
  const [draft, setDraft] = useState(formattedValue);
  const [focused, setFocused] = useState(false);
  const displayedValue = integer ? Math.round(value) : Number(value.toFixed(2));
  const lastTypedValue = useRef(displayedValue);

  useEffect(
    () => () => onInputFocusChange(fieldId, false),
    [fieldId, onInputFocusChange],
  );

  useEffect(() => {
    // Preserve partial input such as "20," only while it still represents the
    // typed value. +/- and other external updates must remain visible in focus.
    if (!focused || displayedValue !== lastTypedValue.current) {
      setDraft(formattedValue);
      lastTypedValue.current = displayedValue;
    }
  }, [focused, formattedValue, displayedValue]);

  return (
    <View
      testID="active-number-field"
      style={{
        // Use only longhands: removing `flex` on a responsive web transition
        // conflicts with the explicit flexShrink and can reset field sizing.
        flexGrow: stacked ? 0 : 1,
        flexBasis: stacked ? "auto" : 0,
        width: stacked ? "100%" : undefined,
        minWidth: 0,
        flexShrink: 0,
      }}
    >
      <View
        testID="active-number-controls"
        style={{
          marginBottom: 6,
          minHeight: 26,
          flexDirection: "column",
          alignItems: "stretch",
          gap: 6,
        }}
      >
        <Text
          style={{
            fontSize: 11,
            lineHeight: 15,
            fontWeight: "500",
            color: colors.muted,
            flexShrink: 1,
          }}
        >
          {label}
        </Text>
        {onDecrease && onIncrease ? (
          <View
            style={{
              flexDirection: "row",
              gap: 8,
              flexShrink: 0,
              alignSelf: "flex-end",
            }}
          >
            <MotionPressable
              accessibilityRole="button"
              accessibilityLabel={`${label} ${t("verringern", "decrease")}`}
              onPress={() => {
                hapticSelection();
                onDecrease();
              }}
              style={({ pressed }) => [
                {
                  width: 44,
                  height: 44,
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: ZAYMAX_DESIGN.radius.round,
                  borderCurve: "continuous",
                  borderWidth: StyleSheet.hairlineWidth,
                  borderColor: colors.border,
                  opacity: pressed ? 0.55 : 1,
                },
              ]}
            >
              <IconSymbol name="minus" size={15} color={colors.foreground} />
            </MotionPressable>
            <MotionPressable
              accessibilityRole="button"
              accessibilityLabel={`${label} ${t("erhöhen", "increase")}`}
              onPress={() => {
                hapticSelection();
                onIncrease();
              }}
              style={({ pressed }) => [
                {
                  width: 44,
                  height: 44,
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: ZAYMAX_DESIGN.radius.round,
                  borderCurve: "continuous",
                  borderWidth: StyleSheet.hairlineWidth,
                  borderColor: colors.border,
                  opacity: pressed ? 0.55 : 1,
                },
              ]}
            >
              <IconSymbol name="plus" size={15} color={colors.foreground} />
            </MotionPressable>
          </View>
        ) : null}
      </View>
      <TextInput
        accessibilityLabel={label}
        value={draft}
        selectTextOnFocus
        maxLength={integer ? 3 : 8}
        maxFontSizeMultiplier={1.6}
        keyboardType={integer ? "number-pad" : "decimal-pad"}
        onFocus={() => {
          setFocused(true);
          onInputFocusChange(fieldId, true);
        }}
        onBlur={() => {
          setFocused(false);
          onInputFocusChange(fieldId, false);
          setDraft(formattedValue);
        }}
        onChangeText={(text) => {
          const sanitized = integer
            ? text.replace(/\D/g, "")
            : text.replace(",", ".").replace(/[^0-9.]/g, "");
          const [whole = "", ...decimalParts] = sanitized.split(".");
          const normalized = integer
            ? sanitized
            : decimalParts.length
              ? `${whole}.${decimalParts.join("").slice(0, 2)}`
              : whole;
          setDraft(
            integer
              ? normalized
              : normalized.replace(".", usesDecimalComma(language) ? "," : "."),
          );
          const parsed = Number(normalized);
          if (normalized !== "" && Number.isFinite(parsed)) {
            lastTypedValue.current = integer
              ? Math.round(parsed)
              : Number(parsed.toFixed(2));
            onChange(parsed);
          }
          if (normalized === "" && !integer) {
            lastTypedValue.current = 0;
            onChange(0);
          }
        }}
        style={{
          minHeight: 58,
          borderRadius: ZAYMAX_DESIGN.radius.input,
          borderCurve: "continuous",
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: colors.border,
          backgroundColor: colors.surface,
          paddingHorizontal: 10,
          paddingVertical: 12,
          textAlign: "center",
          color: colors.foreground,
          fontSize: !stacked && draft.length > 6 ? 18 : 24,
          fontWeight: "600",
          fontVariant: ["tabular-nums"],
        }}
      />
    </View>
  );
}
