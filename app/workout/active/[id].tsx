import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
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
import { ActiveCardio } from "@/components/active-cardio";
import {
  createActiveCardioValue,
  elapsedCardioSeconds,
  finishCardio,
  isCardioExercise,
  isPerformedCardio,
  pauseCardio,
  startCardio,
  validCardioValues,
} from "@/lib/cardio";
import { LiquidGlassSurface } from "@/components/liquid-glass-surface";
import { ScrollEdgeFade } from "@/components/scroll-edge-fade";
import { MotionPressable } from "@/components/motion-pressable";
import {
  easeOut,
  popIn,
  slideIn,
  softFadeIn,
  usePop,
  useValueTick,
} from "@/components/motion-presets";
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
import {
  useCountUp,
  WorkoutFinishMark,
} from "@/components/workout-finish-mark";
import { findWeightRecords, type WeightRecord } from "@/lib/personal-records";
import {
  normalizeProgression,
  progressStrength,
  progressCardio,
} from "@/lib/smart-progression";
import { ExerciseGuide } from "@/components/exercise-guide";
import {
  canSubstitute,
  substituteExercise,
  withSubstitutions,
} from "@/lib/workout-substitution";
import type { CatalogExercise, CoachPreferences } from "@/lib/training-coach";
import { loadProfile } from "@/lib/profile";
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
  type CardioValues,
  type ActiveSetValue,
  type SetGains,
  type WeightUnit,
  type Workout,
  type WorkoutEffort,
  type WorkoutHistoryEntry,
  type WorkoutHistoryExercise,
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
import {
  endWorkoutActivity,
  startWorkoutActivity,
  updateWorkoutActivity,
} from "@/lib/workout-live-activity";
import { useGlassPreferences } from "@/lib/glass-preferences";
import {
  findLastPerformedSet,
  findLastPerformedCardio,
  formatHistoryVolume,
} from "@/lib/workout-history";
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
  completedCardioCount?: number;
  cardioDurationSeconds?: number;
  cardioDistanceKm?: number;
  workoutTitle: string;
  exerciseCount: number;
  skippedExerciseCount: number;
  durationSeconds: number;
  completedSets: number;
  totalVolumeKg: number;
  improvementCount: number;
  personalBestCount: number;
  effort: WorkoutEffort;
  /** Heavier top sets than ever before (shown on the finish moment). */
  personalRecords?: WeightRecord[];
};

function displayWeightGain(
  weightGainKg: number,
  unit: WeightUnit,
  decimalComma = false,
) {
  const value = unit === "lbs" ? weightGainKg * 2.20462 : weightGainKg;
  const text = String(Number(value.toFixed(2)));
  return decimalComma ? text.replace(".", ",") : text;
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

type FocusTarget = { exerciseId: string; setIndex: number };

/**
 * Next set that still needs doing, scanning forward from `from` (same
 * exercise first, then the following exercises, wrapping around). Skipped
 * exercises are ignored. `assumeChecked` treats one set as already done so the
 * caller can advance before React applies the pending session update.
 */
function findOpenSet(
  exercises: readonly { id: string; kind?: string }[],
  current: ActiveSession,
  from?: FocusTarget | null,
  assumeChecked?: FocusTarget | null,
): FocusTarget | null {
  if (!exercises.length) return null;
  const isDone = (exerciseId: string, setIndex: number) =>
    (assumeChecked?.exerciseId === exerciseId &&
      assumeChecked.setIndex === setIndex) ||
    Boolean(current.completedSets[exerciseId]?.[setIndex]);
  const start = from
    ? Math.max(
        0,
        exercises.findIndex((exercise) => exercise.id === from.exerciseId),
      )
    : 0;
  for (let step = 0; step <= exercises.length; step++) {
    const exercise = exercises[(start + step) % exercises.length];
    if (current.skippedExercises[exercise.id]) continue;
    if (isCardioExercise(exercise)) {
      if (
        !current.cardioValues?.[exercise.id]?.completed &&
        assumeChecked?.exerciseId !== exercise.id
      )
        return { exerciseId: exercise.id, setIndex: 0 };
      continue;
    }
    const count = current.setValues[exercise.id]?.length ?? 0;
    // First pass over the starting exercise begins after `from`; the final
    // wrap-around pass revisits its earlier sets.
    const first = step === 0 && from ? from.setIndex : 0;
    const last = step === exercises.length ? (from?.setIndex ?? 0) : count;
    for (let setIndex = first; setIndex < Math.min(last, count); setIndex++) {
      if (!isDone(exercise.id, setIndex))
        return { exerciseId: exercise.id, setIndex };
    }
  }
  return null;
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
  const lastCardio = useRef<Record<string, CardioValues | undefined>>({});
  const coachPreferences = useRef<CoachPreferences | undefined>(undefined);
  const substitutionHistory = useRef<WorkoutHistoryEntry[]>([]);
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
  const [focus, setFocus] = useState<FocusTarget | null>(null);
  const [clockNow, setClockNow] = useState(Date.now);
  // Which way the focus content slides in: forward (next set/exercise) or back.
  const slideDirection = useRef<1 | -1>(1);
  const lastFocusPosition = useRef<number | null>(null);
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
        substitutionHistory.current = history;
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
        const storedWorkout = allWorkouts.find((item) => item.id === id);
        const found = storedWorkout
          ? withSubstitutions(storedWorkout, existing)
          : undefined;
        if (!found) {
          if (mounted) setLoadIssue("missing");
          return;
        }
        coachPreferences.current = found.coachProgram
          ? (await loadProfile().catch(() => undefined))?.coach
          : undefined;
        if (!mounted || expectedGeneration !== getWorkoutDataGeneration())
          return;
        const canResume = existing?.workoutId === id;
        const progression = normalizeProgression(settings.smartProgression);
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
          cardioValues: {},
          substitutions: canResume ? existing.substitutions : undefined,
          progressionSets: canResume ? existing.progressionSets : undefined,
          progressionCardio: canResume ? existing.progressionCardio : undefined,
          restSeconds: settings.restSeconds || DEFAULT_REST,
          restRemaining: canResume ? (existing.restRemaining ?? 0) : 0,
          restEndsAt: canResume ? existing.restEndsAt : undefined,
        };

        found.exercises.forEach((exercise) => {
          if (isCardioExercise(exercise)) {
            if (!canResume) {
              const goal = progressCardio(
                progression,
                history,
                found.id,
                exercise,
              );
              if (goal) (initial.progressionCardio ??= {})[exercise.id] = goal;
            }
            initial.cardioValues![exercise.id] =
              canResume && existing.cardioValues?.[exercise.id]
                ? { ...existing.cardioValues[exercise.id] }
                : createActiveCardioValue(exercise);
            lastCardio.current[exercise.id] = findLastPerformedCardio(
              history,
              found.id,
              exercise,
            );
            initial.setValues[exercise.id] = [];
            initial.baselineSetValues[exercise.id] = [];
            initial.completedSets[exercise.id] = [];
            return;
          }
          const templateValues = setValuesForExercise(exercise);
          const resumedValues = canResume
            ? existing.setValues?.[exercise.id]
            : undefined;
          const next = canResume
            ? undefined
            : progressStrength(
                progression,
                history,
                found.id,
                exercise,
                templateValues,
                settings.weightUnit,
              );
          const values =
            next ?? restoreExerciseSetValues(exercise, resumedValues);
          if (next)
            (initial.progressionSets ??= {})[exercise.id] = next.map(
              (value) => ({ ...value }),
            );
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
          if (previous) {
            previousSetCounts.current[exercise.id] = previous.sets.filter(
              (set) => set.reps > 0,
            ).length;
          }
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
      setClockNow(Date.now());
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
          ) +
          Object.entries(session.cardioValues ?? {}).filter(
            ([exerciseId, value]) =>
              !session.skippedExercises[exerciseId] &&
              value.completed &&
              isPerformedCardio(value),
          ).length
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
          ) +
          Object.keys(session.cardioValues ?? {}).filter(
            (exerciseId) => !session.skippedExercises[exerciseId],
          ).length
        : 0,
    [session],
  );
  const progress =
    totalSets === 0 ? 100 : Math.min(100, (completedCount / totalSets) * 100);
  const hasCardio = Boolean(workout?.exercises.some(isCardioExercise));
  const timerText = `${String(Math.floor(restDisplayRemaining / 60)).padStart(2, "0")}:${String(restDisplayRemaining % 60).padStart(2, "0")}`;

  // The set shown in focus. An explicit choice wins while it stays valid;
  // otherwise resume running cardio before showing the first open set.
  const focused = useMemo<FocusTarget | null>(() => {
    if (!workout || !session) return null;
    const exercise = focus
      ? workout.exercises.find((item) => item.id === focus.exerciseId)
      : undefined;
    if (focus && exercise) {
      if (isCardioExercise(exercise))
        return { exerciseId: exercise.id, setIndex: 0 };
      const count = session.setValues[exercise.id]?.length ?? 0;
      return {
        exerciseId: exercise.id,
        setIndex: Math.max(0, Math.min(focus.setIndex, count - 1)),
      };
    }
    const runningCardio = workout.exercises.find((item) => {
      const value = session.cardioValues?.[item.id];
      return (
        isCardioExercise(item) &&
        !session.skippedExercises[item.id] &&
        !value?.completed &&
        Boolean(value?.startedAt)
      );
    });
    if (runningCardio) return { exerciseId: runningCardio.id, setIndex: 0 };
    return (
      findOpenSet(workout.exercises, session) ??
      (workout.exercises[0]
        ? { exerciseId: workout.exercises[0].id, setIndex: 0 }
        : null)
    );
  }, [focus, workout, session]);

  // Lock screen / Dynamic Island: mirror the focused set and rest timer.
  // Every call is best effort and a no-op on web, Android and old binaries.
  const activityState = useMemo(() => {
    if (!workout || !session || !focused) return null;
    const index = workout.exercises.findIndex(
      (item) => item.id === focused.exerciseId,
    );
    const exercise = workout.exercises[index];
    if (!exercise) return null;
    return {
      exerciseName: exercise.name,
      exerciseKind: isCardioExercise(exercise)
        ? ("cardio" as const)
        : ("strength" as const),
      setNumber: focused.setIndex + 1,
      setCount: Math.max(1, session.setValues[exercise.id]?.length ?? 1),
      exerciseNumber: index + 1,
      exerciseCount: workout.exercises.length,
      restEndsAt: timerRunning ? session.restEndsAt : undefined,
      restSeconds: session.restSeconds,
      restPausedSeconds:
        !timerRunning && session.restRemaining > 0
          ? session.restRemaining
          : undefined,
    };
  }, [workout, session, focused, timerRunning]);
  const activityStateRef = useRef(activityState);
  activityStateRef.current = activityState;
  const activityWorkoutId = session?.workoutId;
  const activityStartedAt = session?.startedAt;
  const activityTitle = workout?.title;

  useEffect(() => {
    const state = activityStateRef.current;
    if (!activityWorkoutId || !activityStartedAt || !activityTitle || !state)
      return;
    void startWorkoutActivity(
      {
        workoutId: activityWorkoutId,
        startedAt: activityStartedAt,
        workoutName: activityTitle,
        labels: {
          set: t("Satz", "Set", "Seria"),
          rest: t("Pause", "Rest", "Przerwa"),
          restDone: t("Pause vorbei", "Rest done", "Koniec przerwy"),
          paused: t("pausiert", "paused", "wstrzymana"),
        },
      },
      state,
    );
    // Start once per session; later changes go through the update below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activityWorkoutId, activityStartedAt, activityTitle]);

  useEffect(() => {
    if (
      !activityWorkoutId ||
      !activityStartedAt ||
      !activityState ||
      finishingRef.current ||
      abortingRef.current
    )
      return;
    void updateWorkoutActivity(
      { workoutId: activityWorkoutId, startedAt: activityStartedAt },
      activityState,
    );
  }, [activityState, activityWorkoutId, activityStartedAt]);

  function focusExerciseAt(index: number) {
    const current = sessionRef.current;
    const exercise = workout?.exercises[index];
    if (!exercise || !current) return;
    updateSession((value) => ({
      ...value,
      cardioValues: Object.fromEntries(
        Object.entries(value.cardioValues ?? {}).map(([key, cardio]) => [
          key,
          key === exercise.id ? cardio : pauseCardio(cardio),
        ]),
      ),
    }));
    const count = current.setValues[exercise.id]?.length ?? 0;
    const checks = current.completedSets[exercise.id] ?? [];
    const open = Array.from({ length: count }, (_, i) => i).find(
      (i) => !checks[i],
    );
    setFocus({ exerciseId: exercise.id, setIndex: open ?? 0 });
  }

  /** Toggle the focused set; completing one moves on to the next open set. */
  function completeFocusedSet() {
    const current = sessionRef.current;
    if (!focused || !current || !workout) return;
    if (finishingRef.current || abortingRef.current) return;
    const wasChecked =
      current.completedSets[focused.exerciseId]?.[focused.setIndex] ?? false;
    toggleSet(focused.exerciseId, focused.setIndex);
    if (wasChecked || current.skippedExercises[focused.exerciseId]) {
      setFocus(focused);
      return;
    }
    setFocus(
      findOpenSet(workout.exercises, current, focused, focused) ?? focused,
    );
  }

  useEffect(() => {
    progressFill.value = withTiming(progress, {
      duration: ZAYMAX_DESIGN.motion.slow,
      easing: easeOut(),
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

  function changeCardio(exerciseId: string, patch: Partial<CardioValues>) {
    updateSession((current) => {
      const value = current.cardioValues?.[exerciseId];
      if (!value || current.skippedExercises[exerciseId]) return current;
      const next = { ...value, ...patch };
      if (!validCardioValues(next) || !isPerformedCardio(next))
        next.completed = false;
      return {
        ...current,
        cardioValues: { ...current.cardioValues, [exerciseId]: next },
      };
    });
  }

  function toggleCardio(exerciseId: string) {
    const value = sessionRef.current?.cardioValues?.[exerciseId];
    if (
      !value ||
      (!value.startedAt && !validCardioValues(value)) ||
      sessionRef.current?.skippedExercises[exerciseId] ||
      finishingRef.current ||
      abortingRef.current
    )
      return;
    const now = Date.now();
    updateSession((current) => ({
      ...current,
      restEndsAt: undefined,
      restRemaining: 0,
      cardioValues: Object.fromEntries(
        Object.entries(current.cardioValues ?? {}).map(([key, cardio]) => [
          key,
          key === exerciseId && !cardio.startedAt
            ? startCardio(cardio, now)
            : pauseCardio(cardio, now),
        ]),
      ),
    }));
    setTimerRunning(false);
    setRestDisplayRemaining(0);
    void cancelRestTimerNotification();
    hapticSelection();
  }

  function completeCardio(exerciseId: string) {
    const value = sessionRef.current?.cardioValues?.[exerciseId];
    if (
      !value ||
      !validCardioValues(value) ||
      elapsedCardioSeconds(value) <= 0 ||
      !workout ||
      sessionRef.current?.skippedExercises[exerciseId] ||
      value.completed ||
      finishingRef.current ||
      abortingRef.current
    )
      return;
    updateSession((current) => ({
      ...current,
      restEndsAt: undefined,
      restRemaining: 0,
      cardioValues: {
        ...current.cardioValues,
        [exerciseId]: finishCardio(current.cardioValues![exerciseId]),
      },
    }));
    setTimerRunning(false);
    setRestDisplayRemaining(0);
    void cancelRestTimerNotification();
    hapticSuccess();
    const key = `${exerciseId}:cardio`;
    if (!rewardedSets.current.has(key)) {
      rewardedSets.current.add(key);
      void playAppSound("setComplete", feedbackSettingsRef.current);
    }
    setFocus(
      findOpenSet(workout.exercises, sessionRef.current!, {
        exerciseId,
        setIndex: 0,
      }) ?? { exerciseId, setIndex: 0 },
    );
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

  function chooseAlternative(exerciseId: string, alternative: CatalogExercise) {
    const current = sessionRef.current;
    if (
      !workout ||
      !current ||
      finishingRef.current ||
      abortingRef.current ||
      dataGeneration.current !== getWorkoutDataGeneration()
    )
      return;
    const next = substituteExercise(
      workout,
      current,
      exerciseId,
      alternative,
      language,
      substitutionHistory.current,
    );
    if (!next) return;
    const replacement = next.workout.exercises.find(
      (exercise) => exercise.id === next.exerciseId,
    );
    if (replacement && isCardioExercise(replacement))
      lastCardio.current[replacement.id] = findLastPerformedCardio(
        substitutionHistory.current,
        workout.id,
        replacement,
      );
    updateSession(() => next.session);
    setWorkout(next.workout);
    setFocus({ exerciseId: next.exerciseId, setIndex: 0 });
    hapticSelection();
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
        cardioValues: current.cardioValues?.[exerciseId]
          ? {
              ...current.cardioValues,
              [exerciseId]: {
                ...pauseCardio(current.cardioValues[exerciseId]),
                completed: skipped
                  ? false
                  : current.cardioValues[exerciseId].completed,
              },
            }
          : current.cardioValues,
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
    updateSession((current) => ({
      ...current,
      cardioValues: Object.fromEntries(
        Object.entries(current.cardioValues ?? {}).map(([key, value]) => [
          key,
          pauseCardio(value, requestedAt),
        ]),
      ),
    }));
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
      void endWorkoutActivity();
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
    const missingCardio = Object.entries(current.cardioValues ?? {}).filter(
      ([key, value]) => !current.skippedExercises[key] && !value.completed,
    ).length;
    const missing =
      missingCardio +
      Object.entries(current.setValues).reduce(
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
        hasCardio
          ? t(
              "Es sind noch Abschnitte offen. Nur abgeschlossene Sätze und Cardio-Einheiten werden gespeichert. Trotzdem beenden?",
              "Some sections are unfinished. Only completed sets and cardio sessions will be saved. Finish anyway?",
              "Niektóre części nie są ukończone. Zapisane zostaną tylko ukończone serie i cardio. Zakończyć mimo to?",
            )
          : t(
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
        .map<WorkoutHistoryExercise>((exercise) => {
          const skipped = Boolean(activeSession.skippedExercises[exercise.id]);
          if (isCardioExercise(exercise)) {
            const value = activeSession.cardioValues?.[exercise.id];
            return {
              exerciseId: exercise.id,
              name: exercise.name,
              kind: "cardio",
              ...(activeSession.progressionCardio?.[exercise.id]
                ? {
                    progressionCardio:
                      activeSession.progressionCardio[exercise.id],
                  }
                : {}),
              skipped: skipped || undefined,
              sets: [],
              cardio:
                !skipped &&
                value?.completed &&
                validCardioValues(value) &&
                isPerformedCardio(value)
                  ? {
                      durationSeconds: value.durationSeconds,
                      distanceKm: value.distanceKm,
                      inclinePercent: value.inclinePercent,
                      speedKmh: value.speedKmh,
                    }
                  : undefined,
            };
          }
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
            ...(activeSession.progressionSets?.[exercise.id]
              ? { progressionSets: activeSession.progressionSets[exercise.id] }
              : {}),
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
        .filter(
          (exercise) =>
            exercise.skipped ||
            exercise.sets.length > 0 ||
            isPerformedCardio(exercise.cardio),
        );
      const completedCardio = historyExercises.filter(
        (exercise) =>
          !exercise.skipped &&
          isCardioExercise(exercise) &&
          isPerformedCardio(exercise.cardio),
      );
      const completedCardioCount = completedCardio.length;
      const cardioDurationSeconds = completedCardio.reduce(
        (sum, exercise) => sum + exercise.cardio!.durationSeconds,
        0,
      );
      const cardioDistanceKm = completedCardio.some(
        (exercise) => exercise.cardio!.distanceKm !== undefined,
      )
        ? completedCardio.reduce(
            (sum, exercise) => sum + (exercise.cardio!.distanceKm ?? 0),
            0,
          )
        : undefined;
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
        completedCardioCount,
        cardioDurationSeconds,
        cardioDistanceKm,
        improvementCount,
        personalBestCount,
        effort,
        exercises: historyExercises,
      };
      const updatedWorkouts = all.map((item) => {
        if (item.id !== workout.id) return item;
        // An explicitly ended but empty attempt remains in history, without
        // marking its template complete or altering the next session's targets.
        if (completedCardioCount === 0 && completedHistorySets.length === 0)
          return item;
        return {
          ...item,
          completedAt,
          updatedAt: completedAt,
          exercises: item.exercises.map((exercise) => {
            if (isCardioExercise(exercise)) return exercise;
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
      void endWorkoutActivity();
      sessionRef.current = null;
      setTimerRunning(false);
      setRestDisplayRemaining(0);
      finishRequestedAtRef.current = null;
      setEffortPromptVisible(false);
      setCompletionSummary({
        workoutTitle: workout.title,
        exerciseCount: historyExercises.filter(
          (exercise) =>
            !exercise.skipped &&
            (exercise.sets.length > 0 || isPerformedCardio(exercise.cardio)),
        ).length,
        skippedExerciseCount: historyExercises.filter(
          (exercise) => exercise.skipped,
        ).length,
        durationSeconds,
        completedSets: completedHistorySets.length,
        completedCardioCount,
        cardioDurationSeconds,
        cardioDistanceKm,
        totalVolumeKg,
        improvementCount,
        personalBestCount,
        effort,
        personalRecords: findWeightRecords(
          history,
          historyExercises,
          weightUnit,
        ),
      });
      hapticSuccess();
      if (
        completedCardioCount > 0 ||
        completedHistorySets.some((set) => set.reps > 0)
      )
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

  const exerciseCount = workout.exercises.length;
  const focusExerciseIndex = focused
    ? Math.max(
        0,
        workout.exercises.findIndex(
          (exercise) => exercise.id === focused.exerciseId,
        ),
      )
    : 0;
  const focusExercise = workout.exercises[focusExerciseIndex];
  const focusIsCardio = focusExercise && isCardioExercise(focusExercise);
  const focusCardio = focusExercise
    ? session.cardioValues?.[focusExercise.id]
    : undefined;
  const focusValues = focusExercise
    ? (session.setValues[focusExercise.id] ?? [])
    : [];
  const focusChecks = focusExercise
    ? (session.completedSets[focusExercise.id] ?? [])
    : [];
  const focusSkipped = focusExercise
    ? Boolean(session.skippedExercises[focusExercise.id])
    : false;
  const focusSetIndex = focused
    ? Math.min(focused.setIndex, Math.max(0, focusValues.length - 1))
    : 0;
  const focusValue = focusValues[focusSetIndex];
  const focusPosition = focusExerciseIndex * 1000 + focusSetIndex;
  if (
    lastFocusPosition.current !== null &&
    lastFocusPosition.current !== focusPosition
  )
    slideDirection.current = focusPosition > lastFocusPosition.current ? 1 : -1;
  lastFocusPosition.current = focusPosition;
  const focusChecked = focusChecks[focusSetIndex] ?? false;
  const focusBaseline =
    focusExercise && focusValue
      ? (session.baselineSetValues[focusExercise.id]?.[focusSetIndex] ??
        focusValue)
      : null;
  const focusHasHistory =
    focusExercise &&
    findLastPerformedSet(
      substitutionHistory.current,
      workout.id,
      focusExercise,
      focusSetIndex + 1,
    );
  const focusGains =
    focusValue && focusBaseline
      ? gainsForSet(focusValue, focusBaseline, weightUnit)
      : { repsGain: 0, weightGainKg: 0 };
  const focusHasGain = focusGains.repsGain > 0 || focusGains.weightGainKg > 0;
  const focusShownWeight =
    !focusValue || focusValue.weightKg === null
      ? 0
      : weightUnit === "lbs"
        ? focusValue.weightKg * 2.20462
        : focusValue.weightKg;
  const allSetsDone = totalSets > 0 && completedCount >= totalSets;
  const weightStep = weightUnit === "kg" ? 0.5 : 1;
  const completionEffort = completionSummary
    ? EFFORT_OPTIONS.find((option) => option.value === completionSummary.effort)
    : undefined;
  const completionRecords = completionSummary?.personalRecords ?? [];
  return (
    <ScreenContainer className="px-5" containerClassName="bg-background">
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
        automaticallyAdjustKeyboardInsets={Platform.OS === "ios"}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: restDockClearance }}
        scrollIndicatorInsets={{ bottom: restDockClearance }}
        // The glass header floats; the workout scrolls beneath it.
        stickyHeaderIndices={[0]}
      >
        <View
          testID="active-header"
          style={{
            paddingTop: 12,
            paddingBottom: 4,
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            zIndex: 2,
          }}
        >
          <ScrollEdgeFade />
          <GlassButton
            accessibilityLabel={t("Zurück", "Back")}
            onPress={() => {
              hapticTap();
              if (router.canGoBack()) {
                router.back();
              } else {
                router.replace("/");
              }
            }}
            surfaceStyle={{ width: 44, height: 44 }}
          >
            <IconSymbol
              name="chevron.left"
              size={20}
              color={colors.foreground}
            />
          </GlassButton>
          <LiquidGlassSurface
            style={{
              flex: 1,
              minWidth: 0,
              minHeight: 44,
              paddingHorizontal: 14,
              paddingVertical: 4,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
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
              testID="active-exercise-position"
              style={{
                ...ZAYMAX_DESIGN.typography.caption,
                color: colors.muted,
              }}
            >
              {t(
                `Übung ${focusExerciseIndex + 1} von ${exerciseCount}`,
                `Exercise ${focusExerciseIndex + 1} of ${exerciseCount}`,
                `Ćwiczenie ${focusExerciseIndex + 1} z ${exerciseCount}`,
              )}
            </Text>
          </LiquidGlassSurface>
          <LiquidGlassSurface
            accessible
            accessibilityLabel={t(
              `Trainingszeit ${formatWorkoutClock(workoutElapsedSeconds)}`,
              `Workout time ${formatWorkoutClock(workoutElapsedSeconds)}`,
              `Czas treningu ${formatWorkoutClock(workoutElapsedSeconds)}`,
            )}
            style={{
              minWidth: 64,
              height: 44,
              paddingHorizontal: 12,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text
              style={{
                ...ZAYMAX_DESIGN.typography.caption,
                fontWeight: "600",
                color: ZAYMAX_DESIGN.colors.accent,
                fontVariant: ["tabular-nums"],
              }}
            >
              {formatWorkoutClock(workoutElapsedSeconds)}
            </Text>
          </LiquidGlassSurface>
        </View>

        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={
            hasCardio
              ? t(
                  `${completedCount} von ${totalSets} Abschnitten erledigt`,
                  `${completedCount} of ${totalSets} sections done`,
                  `${completedCount} z ${totalSets} części ukończono`,
                )
              : t(
                  `${completedCount} von ${totalSets} Sätzen erledigt`,
                  `${completedCount} of ${totalSets} sets done`,
                  `${completedCount} z ${totalSets} serii ukończono`,
                )
          }
          style={{
            marginTop: 16,
            height: 4,
            overflow: "hidden",
            borderRadius: ZAYMAX_DESIGN.radius.round,
            borderCurve: "continuous",
            backgroundColor: ZAYMAX_DESIGN.colors.surfaceRaised,
          }}
        >
          <Animated.View
            style={[
              {
                height: "100%",
                borderRadius: ZAYMAX_DESIGN.radius.round,
                borderCurve: "continuous",
                backgroundColor: ZAYMAX_DESIGN.colors.accent,
              },
              progressStyle,
            ]}
          />
        </View>
        <View
          style={{
            marginTop: 8,
            minHeight: 22,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Animated.View
              style={[
                {
                  width: 6,
                  height: 6,
                  borderRadius: 3,
                  backgroundColor: ZAYMAX_DESIGN.colors.accent,
                },
                emeraldStyle,
              ]}
              pointerEvents="none"
            />
            <Text
              style={{
                ...ZAYMAX_DESIGN.typography.caption,
                color: colors.muted,
              }}
            >
              {completedCount}/{totalSets}{" "}
              {hasCardio
                ? t("erledigt", "done", "ukończono")
                : t("Sätze", "sets", "serii")}
            </Text>
          </View>
          {improvement ? (
            <Animated.View
              key={improvement.sequence}
              entering={popIn(reduceMotion)}
              testID="active-progress-gains"
              style={{ flexDirection: "row", alignItems: "center", gap: 10 }}
            >
              {improvement.repsGain ? (
                <ProgressMark
                  icon="medal.fill"
                  value={`+${improvement.repsGain}`}
                  size={15}
                />
              ) : null}
              {improvement.weightGainKg ? (
                <ProgressMark
                  icon="dumbbell.fill"
                  value={`+${displayWeightGain(improvement.weightGainKg, weightUnit, usesDecimalComma(language))}`}
                  size={15}
                />
              ) : null}
            </Animated.View>
          ) : (
            <Text
              style={{
                ...ZAYMAX_DESIGN.typography.caption,
                color: colors.muted,
              }}
            >
              {Math.round(progress)} %
            </Text>
          )}
        </View>

        {workout.coachProgram?.level === "beginner" && completedCount === 0 ? (
          <View
            style={{
              marginTop: 16,
              padding: 14,
              borderRadius: ZAYMAX_DESIGN.radius.card,
              borderCurve: "continuous",
              backgroundColor: ZAYMAX_DESIGN.colors.surface,
              gap: 5,
            }}
          >
            <Text
              style={{
                color: ZAYMAX_DESIGN.colors.accent,
                fontSize: 13,
                fontWeight: "600",
              }}
            >
              {t(
                "Aufwärmen & Technik",
                "Warm-up & technique",
                "Rozgrzewka i technika",
              )}
            </Text>
            <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 20 }}>
              {t(
                "5 Minuten locker bewegen. Übung erst mit leichtem Gewicht ausprobieren. Ein Satz besteht aus mehreren Wiederholungen; hake ihn nach der Ausführung ab.",
                "Move gently for five minutes. Practice each exercise with a light load. A set contains several repetitions; check it off when performed.",
                "Poruszaj się lekko przez pięć minut. Wypróbuj ćwiczenie z małym obciążeniem. Seria to kilka powtórzeń; zaznacz ją po wykonaniu.",
              )}
            </Text>
          </View>
        ) : null}
        {focusExercise ? (
          <Animated.View
            key={focusExercise.id}
            testID="active-focus"
            entering={slideIn(slideDirection.current, reduceMotion)}
            style={{ marginTop: 24, alignItems: "center" }}
          >
            <View
              style={{
                width: "100%",
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
              }}
            >
              <ExerciseStepButton
                direction="previous"
                disabled={focusExerciseIndex === 0}
                label={t(
                  "Vorherige Übung",
                  "Previous exercise",
                  "Poprzednie ćwiczenie",
                )}
                onPress={() => focusExerciseAt(focusExerciseIndex - 1)}
                colors={colors}
              />
              <Text
                testID="active-exercise-name"
                accessibilityRole="header"
                style={{
                  ...ZAYMAX_DESIGN.typography.pageTitle,
                  fontSize: 24,
                  lineHeight: 30,
                  color: colors.foreground,
                  flex: 1,
                  minWidth: 0,
                  textAlign: "center",
                }}
              >
                {focusExercise.name}
              </Text>
              <ExerciseStepButton
                direction="next"
                disabled={focusExerciseIndex >= exerciseCount - 1}
                label={t(
                  "Nächste Übung",
                  "Next exercise",
                  "Następne ćwiczenie",
                )}
                onPress={() => focusExerciseAt(focusExerciseIndex + 1)}
                colors={colors}
              />
            </View>
            <Text
              style={{
                ...ZAYMAX_DESIGN.typography.body,
                color: focusSkipped
                  ? colors.muted
                  : focusChecked
                    ? ZAYMAX_DESIGN.colors.accent
                    : colors.muted,
                marginTop: 2,
              }}
            >
              {focusSkipped
                ? t("Heute ausgelassen", "Skipped today", "Pominięto dzisiaj")
                : focusIsCardio
                  ? focusCardio?.completed
                    ? t(
                        "Cardio · erledigt",
                        "Cardio · done",
                        "Cardio · ukończone",
                      )
                    : "Cardio"
                  : focusValues.length
                    ? `${t(
                        `Satz ${focusSetIndex + 1} von ${focusValues.length}`,
                        `Set ${focusSetIndex + 1} of ${focusValues.length}`,
                        `Seria ${focusSetIndex + 1} z ${focusValues.length}`,
                      )}${focusChecked ? ` · ${t("erledigt", "done", "ukończona")}` : ""}`
                    : t("Keine Sätze", "No sets", "Brak serii")}
            </Text>

            <ExerciseGuide
              key={focusExercise.id}
              name={focusExercise.name}
              kind={focusExercise.kind}
              coach={coachPreferences.current}
              disabled={finishing || aborting}
              onSelect={
                canSubstitute(session, focusExercise)
                  ? (item) => chooseAlternative(focusExercise.id, item)
                  : undefined
              }
            />
            {focusSkipped ? (
              <View
                style={{ width: "100%", marginTop: 28, alignItems: "center" }}
              >
                <Text
                  style={{
                    ...ZAYMAX_DESIGN.typography.body,
                    color: colors.muted,
                    textAlign: "center",
                    maxWidth: 300,
                  }}
                >
                  {t(
                    "Diese Übung wird heute nicht gewertet und bleibt in deinem Workout erhalten.",
                    "This exercise will not count today and stays in your workout.",
                    "To ćwiczenie nie będzie dziś liczone i pozostanie w Twoim treningu.",
                  )}
                </Text>
                <MotionPressable
                  testID="active-skip-exercise"
                  accessibilityRole="button"
                  accessibilityState={{ selected: true }}
                  aria-pressed
                  accessibilityLabel={t(
                    "Übung heute doch trainieren",
                    "Train exercise today",
                    "Wykonaj ćwiczenie dzisiaj",
                  )}
                  onPress={() => toggleExerciseSkipped(focusExercise.id)}
                  style={({ pressed }) => ({
                    marginTop: 18,
                    minHeight: 50,
                    paddingHorizontal: 24,
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: ZAYMAX_DESIGN.radius.round,
                    borderCurve: "continuous",
                    backgroundColor: ZAYMAX_DESIGN.colors.surfaceRaised,
                    opacity: pressed ? 0.7 : 1,
                  })}
                >
                  <Text
                    style={{
                      ...ZAYMAX_DESIGN.typography.button,
                      color: colors.foreground,
                    }}
                  >
                    {t("Doch trainieren", "Train it", "Wykonaj ćwiczenie")}
                  </Text>
                </MotionPressable>
              </View>
            ) : focusIsCardio && focusCardio ? (
              <ActiveCardio
                key={focusExercise.id}
                exercise={
                  session.progressionCardio?.[focusExercise.id]
                    ? {
                        ...focusExercise,
                        cardio: session.progressionCardio[focusExercise.id],
                      }
                    : focusExercise
                }
                smartProgression={Boolean(
                  session.progressionCardio?.[focusExercise.id],
                )}
                value={focusCardio}
                previous={lastCardio.current[focusExercise.id]}
                now={clockNow}
                disabled={finishing || aborting}
                onChange={(patch) => changeCardio(focusExercise.id, patch)}
                onToggle={() => toggleCardio(focusExercise.id)}
                onComplete={() => completeCardio(focusExercise.id)}
                onSkip={() => toggleExerciseSkipped(focusExercise.id)}
                onInputFocusChange={onInputFocusChange}
              />
            ) : focusValue ? (
              <>
                <Animated.View
                  key={`${focusExercise.id}:${focusSetIndex}`}
                  entering={slideIn(slideDirection.current, reduceMotion)}
                  testID="active-set-surface"
                  style={{
                    position: "relative",
                    width: "100%",
                    marginTop: 20,
                    paddingVertical: 20,
                    paddingHorizontal: 12,
                    borderRadius: ZAYMAX_DESIGN.radius.hero,
                    borderCurve: "continuous",
                    backgroundColor: focusChecked
                      ? ZAYMAX_DESIGN.colors.successSoft
                      : ZAYMAX_DESIGN.colors.surface,
                    overflow: "hidden",
                  }}
                >
                  {improvement?.exerciseId === focusExercise.id &&
                  improvement.setIndex === focusSetIndex &&
                  improvement.repsGain > 0 &&
                  improvement.weightGainKg > 0 ? (
                    <EmeraldConfetti burst={improvement.sequence} />
                  ) : null}
                  <View
                    testID="active-set-fields"
                    style={{
                      flexDirection: stackedNumberFields ? "column" : "row",
                      gap: stackedNumberFields ? 20 : 8,
                    }}
                  >
                    <NumberField
                      stacked={stackedNumberFields}
                      fieldId={`${focusExercise.id}:${focusSetIndex}:reps`}
                      onInputFocusChange={onInputFocusChange}
                      label={t("Wiederholungen", "Repetitions")}
                      caption={t("Wdh.", "reps", "powt.")}
                      value={focusValue.reps}
                      integer
                      colors={colors}
                      onDecrease={() =>
                        adjustReps(focusExercise.id, focusSetIndex, -1)
                      }
                      onIncrease={() =>
                        adjustReps(focusExercise.id, focusSetIndex, 1)
                      }
                      onChange={(nextValue) =>
                        changeReps(focusExercise.id, focusSetIndex, nextValue)
                      }
                    />
                    <NumberField
                      stacked={stackedNumberFields}
                      fieldId={`${focusExercise.id}:${focusSetIndex}:weight`}
                      onInputFocusChange={onInputFocusChange}
                      label={t(
                        `Gewicht (${weightUnit})`,
                        `Weight (${weightUnit})`,
                        `Ciężar (${weightUnit})`,
                      )}
                      caption={weightUnit}
                      value={focusShownWeight}
                      colors={colors}
                      onDecrease={() =>
                        adjustWeight(
                          focusExercise.id,
                          focusSetIndex,
                          -weightStep,
                        )
                      }
                      onIncrease={() =>
                        adjustWeight(
                          focusExercise.id,
                          focusSetIndex,
                          weightStep,
                        )
                      }
                      onChange={(nextValue) =>
                        changeWeight(focusExercise.id, focusSetIndex, nextValue)
                      }
                    />
                  </View>
                  <View
                    style={{
                      marginTop: 16,
                      flexDirection: "row",
                      flexWrap: "wrap",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 10,
                    }}
                  >
                    {focusBaseline ? (
                      <Text
                        style={{
                          ...ZAYMAX_DESIGN.typography.caption,
                          color: colors.muted,
                          textAlign: "center",
                        }}
                      >
                        {focusHasHistory
                          ? t("Letztes Mal", "Last time")
                          : t("Ziel", "Target", "Cel")}{" "}
                        {focusBaseline.weightKg
                          ? `${focusBaseline.reps} × ${displayWeight(focusBaseline.weightKg, weightUnit, usesDecimalComma(language))}`
                          : `${focusBaseline.reps} ${t("Wdh.", "reps")} · ${t("ohne Gewicht", "no weight")}`}
                      </Text>
                    ) : null}
                    {session.progressionSets?.[focusExercise.id] &&
                    !focusChecks[focusSetIndex] ? (
                      <Text
                        testID="active-smart-progression"
                        style={{
                          color: ZAYMAX_DESIGN.colors.accent,
                          fontSize: 13,
                        }}
                      >
                        {t(
                          "Smart Progression · Ziel automatisch angepasst",
                          "Smart Progression · Target adjusted automatically",
                          "Smart Progression · Cel dostosowany automatycznie",
                        )}
                      </Text>
                    ) : null}
                    {focusHasGain ? (
                      <View
                        testID="active-set-gains"
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 8,
                        }}
                      >
                        {focusGains.repsGain ? (
                          <ProgressMark
                            icon="medal.fill"
                            value={`+${focusGains.repsGain}`}
                            size={14}
                          />
                        ) : null}
                        {focusGains.weightGainKg ? (
                          <ProgressMark
                            icon="dumbbell.fill"
                            value={`+${displayWeightGain(focusGains.weightGainKg, weightUnit, usesDecimalComma(language))}`}
                            size={14}
                          />
                        ) : null}
                      </View>
                    ) : null}
                  </View>
                </Animated.View>

                <View
                  testID="active-set-chips"
                  style={{
                    marginTop: 16,
                    flexDirection: "row",
                    flexWrap: "wrap",
                    justifyContent: "center",
                    gap: 8,
                  }}
                >
                  {focusValues.map((_, setIndex) => {
                    const done = focusChecks[setIndex] ?? false;
                    const current = setIndex === focusSetIndex;
                    return (
                      <MotionPressable
                        key={setIndex}
                        accessibilityRole="button"
                        accessibilityState={{ selected: current }}
                        accessibilityLabel={t(
                          `Satz ${setIndex + 1} anzeigen${done ? ", erledigt" : ""}`,
                          `Show set ${setIndex + 1}${done ? ", done" : ""}`,
                          `Pokaż serię ${setIndex + 1}${done ? ", ukończona" : ""}`,
                        )}
                        onPress={() => {
                          hapticSelection();
                          setFocus({
                            exerciseId: focusExercise.id,
                            setIndex,
                          });
                        }}
                        style={({ pressed }) => ({
                          width: 44,
                          height: 44,
                          alignItems: "center",
                          justifyContent: "center",
                          borderRadius: ZAYMAX_DESIGN.radius.round,
                          borderCurve: "continuous",
                          borderWidth: current ? 2 : 0,
                          borderColor: current
                            ? colors.foreground
                            : "transparent",
                          backgroundColor: done
                            ? ZAYMAX_DESIGN.colors.accent
                            : ZAYMAX_DESIGN.colors.surface,
                          opacity: pressed ? 0.65 : 1,
                        })}
                      >
                        <ChipPop done={done} reduceMotion={reduceMotion}>
                          <Text
                            style={{
                              ...ZAYMAX_DESIGN.typography.caption,
                              fontWeight: "700",
                              color: done
                                ? ZAYMAX_DESIGN.colors.onAction
                                : colors.foreground,
                            }}
                          >
                            {done ? "✓" : setIndex + 1}
                          </Text>
                        </ChipPop>
                      </MotionPressable>
                    );
                  })}
                  <MotionPressable
                    accessibilityRole="button"
                    accessibilityLabel={t("Satz hinzufügen", "Add set")}
                    disabled={focusValues.length >= 20}
                    onPress={() => {
                      const nextIndex = focusValues.length;
                      addSet(focusExercise.id);
                      setFocus({
                        exerciseId: focusExercise.id,
                        setIndex: nextIndex,
                      });
                    }}
                    style={({ pressed }) => ({
                      width: 44,
                      height: 44,
                      alignItems: "center",
                      justifyContent: "center",
                      borderRadius: ZAYMAX_DESIGN.radius.round,
                      borderCurve: "continuous",
                      borderWidth: 1,
                      borderStyle: "dashed",
                      borderColor: ZAYMAX_DESIGN.colors.borderStrong,
                      opacity:
                        focusValues.length >= 20 ? 0.3 : pressed ? 0.6 : 1,
                    })}
                  >
                    <IconSymbol name="plus" size={16} color={colors.muted} />
                  </MotionPressable>
                </View>

                <MotionPressable
                  testID="active-complete-set"
                  pressFeel="emphasis"
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: focusChecked }}
                  aria-checked={focusChecked}
                  accessibilityLabel={t(
                    `Satz ${focusSetIndex + 1} abhaken`,
                    `Complete set ${focusSetIndex + 1}`,
                    `Oznacz serię ${focusSetIndex + 1} jako ukończoną`,
                  )}
                  disabled={aborting || finishing}
                  onPress={completeFocusedSet}
                  style={({ pressed }) => ({
                    width: "100%",
                    marginTop: 20,
                    minHeight: 58,
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: ZAYMAX_DESIGN.radius.round,
                    borderCurve: "continuous",
                    backgroundColor: focusChecked
                      ? ZAYMAX_DESIGN.colors.surfaceRaised
                      : ZAYMAX_DESIGN.colors.action,
                    opacity: aborting || finishing ? 0.4 : pressed ? 0.82 : 1,
                  })}
                >
                  <Text
                    style={{
                      ...ZAYMAX_DESIGN.typography.button,
                      fontSize: 17,
                      color: focusChecked
                        ? colors.foreground
                        : ZAYMAX_DESIGN.colors.onAction,
                    }}
                  >
                    {focusChecked
                      ? t(
                          "Satz wieder öffnen",
                          "Reopen set",
                          "Otwórz serię ponownie",
                        )
                      : t("Satz fertig", "Set done", "Seria gotowa")}
                  </Text>
                </MotionPressable>

                <View
                  style={{
                    marginTop: 6,
                    flexDirection: "row",
                    flexWrap: "wrap",
                    justifyContent: "center",
                  }}
                >
                  <QuietAction
                    label={t("Satz entfernen", "Remove set")}
                    disabled={focusValues.length <= 1}
                    onPress={() => removeSet(focusExercise.id)}
                    colors={colors}
                  />
                  <QuietAction
                    testID="active-skip-exercise"
                    label={t("Heute auslassen", "Skip today", "Pomiń dzisiaj")}
                    accessibilityLabel={t(
                      "Übung heute auslassen",
                      "Skip exercise today",
                      "Pomiń ćwiczenie dzisiaj",
                    )}
                    onPress={() => toggleExerciseSkipped(focusExercise.id)}
                    colors={colors}
                  />
                </View>
              </>
            ) : (
              <MotionPressable
                accessibilityRole="button"
                accessibilityLabel={t("Satz hinzufügen", "Add set")}
                onPress={() => {
                  addSet(focusExercise.id);
                  setFocus({ exerciseId: focusExercise.id, setIndex: 0 });
                }}
                style={({ pressed }) => ({
                  marginTop: 24,
                  minHeight: 50,
                  paddingHorizontal: 24,
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: ZAYMAX_DESIGN.radius.round,
                  borderCurve: "continuous",
                  backgroundColor: ZAYMAX_DESIGN.colors.surfaceRaised,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <Text
                  style={{
                    ...ZAYMAX_DESIGN.typography.button,
                    color: colors.foreground,
                  }}
                >
                  {t("Satz hinzufügen", "Add set")}
                </Text>
              </MotionPressable>
            )}
          </Animated.View>
        ) : null}

        {allSetsDone ? (
          <Animated.Text
            entering={softFadeIn(reduceMotion)}
            style={{
              ...ZAYMAX_DESIGN.typography.body,
              color: ZAYMAX_DESIGN.colors.accent,
              textAlign: "center",
              marginTop: 24,
            }}
          >
            {hasCardio
              ? t(
                  "Alles erledigt. Stark!",
                  "All done. Great work!",
                  "Wszystko ukończone. Świetna robota!",
                )
              : t(
                  "Alle Sätze erledigt. Stark!",
                  "All sets done. Strong work!",
                  "Wszystkie serie ukończone. Mocno!",
                )}
          </Animated.Text>
        ) : null}

        <MotionPressable
          accessibilityRole="button"
          pressFeel={allSetsDone ? "emphasis" : "subtle"}
          onPress={finish}
          disabled={aborting || finishing}
          style={({ pressed }) => [
            {
              marginTop: allSetsDone ? 12 : 28,
              minHeight: 54,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: ZAYMAX_DESIGN.radius.round,
              borderCurve: "continuous",
              backgroundColor: allSetsDone
                ? ZAYMAX_DESIGN.colors.action
                : ZAYMAX_DESIGN.colors.surface,
              opacity: aborting || finishing ? 0.4 : pressed ? 0.8 : 1,
            },
          ]}
        >
          <Text
            style={{
              ...ZAYMAX_DESIGN.typography.button,
              textAlign: "center",
              color: allSetsDone
                ? ZAYMAX_DESIGN.colors.onAction
                : colors.foreground,
            }}
          >
            {t("Workout beenden", "Finish workout")}
          </Text>
        </MotionPressable>

        <Text
          style={{
            ...ZAYMAX_DESIGN.typography.sectionTitle,
            color: colors.foreground,
            marginTop: 32,
            marginBottom: 8,
          }}
        >
          {t("Übersicht", "Overview", "Przegląd")}
        </Text>
        <View
          testID="active-exercise-overview"
          style={{
            borderRadius: ZAYMAX_DESIGN.radius.card,
            borderCurve: "continuous",
            backgroundColor: ZAYMAX_DESIGN.colors.surface,
            overflow: "hidden",
          }}
        >
          {workout.exercises.map((exercise, exerciseIndex) => {
            const values = session.setValues[exercise.id] ?? [];
            const checks = session.completedSets[exercise.id] ?? [];
            const skipped = Boolean(session.skippedExercises[exercise.id]);
            const cardio = isCardioExercise(exercise);
            const done = cardio
              ? Number(Boolean(session.cardioValues?.[exercise.id]?.completed))
              : checks.filter(Boolean).length;
            const count = cardio ? 1 : values.length;
            const current = exerciseIndex === focusExerciseIndex;
            const finished = !skipped && count > 0 && done >= count;
            return (
              <MotionPressable
                key={exercise.id}
                accessibilityRole="button"
                accessibilityState={{ selected: current }}
                accessibilityLabel={
                  cardio
                    ? `${exercise.name}, Cardio, ${skipped ? t("ausgelassen", "skipped", "pominięte") : finished ? t("erledigt", "done", "ukończone") : t("offen", "open", "otwarte")}`
                    : t(
                        `${exercise.name} öffnen, ${skipped ? "ausgelassen" : `${done} von ${values.length} Sätzen`}`,
                        `Open ${exercise.name}, ${skipped ? "skipped" : `${done} of ${values.length} sets`}`,
                        `Otwórz ${exercise.name}, ${skipped ? "pominięto" : `${done} z ${values.length} serii`}`,
                      )
                }
                onPress={() => focusExerciseAt(exerciseIndex)}
                style={({ pressed }) => ({
                  minHeight: 52,
                  paddingHorizontal: 16,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                  borderTopWidth:
                    exerciseIndex === 0 ? 0 : StyleSheet.hairlineWidth,
                  borderTopColor: colors.border,
                  opacity: pressed ? 0.6 : 1,
                })}
              >
                <View
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: 4,
                    backgroundColor: finished
                      ? ZAYMAX_DESIGN.colors.accent
                      : current
                        ? colors.foreground
                        : ZAYMAX_DESIGN.colors.surfaceRaised,
                  }}
                />
                <Text
                  numberOfLines={1}
                  style={{
                    ...ZAYMAX_DESIGN.typography.body,
                    fontWeight: current ? "600" : "400",
                    color: skipped ? colors.muted : colors.foreground,
                    flex: 1,
                    minWidth: 0,
                  }}
                >
                  {exercise.name}
                </Text>
                <Text
                  style={{
                    ...ZAYMAX_DESIGN.typography.caption,
                    color: finished
                      ? ZAYMAX_DESIGN.colors.accent
                      : colors.muted,
                    fontVariant: ["tabular-nums"],
                  }}
                >
                  {skipped
                    ? t("Ausgelassen", "Skipped", "Pominięto")
                    : cardio
                      ? finished
                        ? t("Erledigt", "Done", "Gotowe")
                        : formatWorkoutClock(
                            elapsedCardioSeconds(
                              session.cardioValues?.[exercise.id],
                              clockNow,
                            ),
                          )
                      : `${done}/${values.length}`}
                </Text>
              </MotionPressable>
            );
          })}
        </View>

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
              marginTop: 16,
              minHeight: 48,
              alignItems: "center",
              justifyContent: "center",
              opacity: aborting || finishing ? 0.4 : pressed ? 0.55 : 1,
            },
          ]}
        >
          <Text
            style={{
              ...ZAYMAX_DESIGN.typography.button,
              fontSize: 15,
              textAlign: "center",
              color: colors.muted,
            }}
          >
            {aborting
              ? t("Wird abgebrochen …", "Cancelling …", "Przerywanie …")
              : t("Training abbrechen", "Cancel workout", "Przerwij trening")}
          </Text>
        </MotionPressable>
      </ScrollView>

      {feedbackSettings.restTimerEnabled &&
        !focusIsCardio &&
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
              remainingSeconds={restDisplayRemaining}
              totalSeconds={Math.max(
                session.restSeconds || DEFAULT_REST,
                restDisplayRemaining,
              )}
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
              {t("Training abgeschlossen", "Workout completed")}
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
        animationType={reduceMotion || Platform.OS === "web" ? "none" : "fade"}
        onRequestClose={() => {}}
      >
        <ScrollView
          showsVerticalScrollIndicator={false}
          style={{ flex: 1, backgroundColor: ZAYMAX_DESIGN.colors.background }}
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
              testID="workout-finish"
              style={{ width: "100%", maxWidth: 440, alignSelf: "center" }}
            >
              <View style={{ alignItems: "center" }}>
                <WorkoutFinishMark reduceMotion={reduceMotion} />
                <Animated.View
                  entering={softFadeIn(reduceMotion, 200)}
                  style={{ width: "100%", alignItems: "center" }}
                >
                  <Text
                    style={{
                      ...ZAYMAX_DESIGN.typography.eyebrow,
                      marginTop: 18,
                      color: colors.muted,
                      textAlign: "center",
                    }}
                  >
                    {t(
                      "Workout gespeichert",
                      "Workout saved",
                      "Trening zapisany",
                    )}
                  </Text>
                  <Text
                    accessibilityRole="header"
                    style={{
                      ...ZAYMAX_DESIGN.typography.pageTitle,
                      marginTop: 4,
                      color: colors.foreground,
                      textAlign: "center",
                    }}
                  >
                    {t(
                      "Stark abgeschlossen.",
                      "Strong finish.",
                      "Mocne zakończenie.",
                    )}
                  </Text>
                  <Text
                    testID="workout-summary-title"
                    style={{
                      ...ZAYMAX_DESIGN.typography.body,
                      marginTop: 6,
                      color: colors.muted,
                      textAlign: "center",
                      flexShrink: 1,
                    }}
                  >
                    {completionSummary.workoutTitle}
                  </Text>
                </Animated.View>
              </View>

              <Animated.View
                testID="workout-finish-duration-block"
                entering={softFadeIn(reduceMotion, 320)}
                style={{ marginTop: 26, alignItems: "center" }}
              >
                <Text
                  style={{
                    ...ZAYMAX_DESIGN.typography.caption,
                    color: colors.muted,
                  }}
                >
                  {t("Dauer", "Duration", "Czas")}
                </Text>
                <Text
                  testID="workout-finish-duration"
                  style={{
                    marginTop: 2,
                    fontSize: 40,
                    lineHeight: 48,
                    fontWeight: "600",
                    letterSpacing: -1,
                    fontVariant: ["tabular-nums"],
                    color: colors.foreground,
                    textAlign: "center",
                    flexShrink: 1,
                  }}
                >
                  {formatWorkoutDuration(
                    completionSummary.durationSeconds,
                    language,
                  )}
                </Text>
                <Text
                  style={{
                    ...ZAYMAX_DESIGN.typography.caption,
                    marginTop: 4,
                    color: colors.muted,
                    textAlign: "center",
                  }}
                >
                  {t("Gefühl", "Feeling")} ·{" "}
                  {completionEffort
                    ? t(
                        completionEffort.deLabel,
                        completionEffort.enLabel,
                        completionEffort.plLabel,
                      )
                    : ""}
                </Text>
              </Animated.View>

              <Animated.View
                testID="workout-summary-results"
                entering={softFadeIn(reduceMotion, 420)}
                style={{
                  marginTop: 24,
                  borderRadius: ZAYMAX_DESIGN.radius.card,
                  borderCurve: "continuous",
                  backgroundColor: ZAYMAX_DESIGN.colors.surface,
                  padding: 16,
                }}
              >
                <View
                  style={{ flexDirection: "row", flexWrap: "wrap", gap: 16 }}
                >
                  {completionSummary.completedSets > 0 && (
                    <SummaryMetric
                      label={t("Sätze", "Sets")}
                      value={String(completionSummary.completedSets)}
                      countTo={completionSummary.completedSets}
                      formatCount={(value) => String(Math.round(value))}
                      animate={!reduceMotion}
                      colors={colors}
                    />
                  )}
                  <SummaryMetric
                    label={t("Übungen", "Exercises", "Ćwiczenia")}
                    value={String(completionSummary.exerciseCount)}
                    colors={colors}
                  />
                  {completionSummary.completedSets > 0 && (
                    <SummaryMetric
                      label={t("Volumen", "Volume", "Objętość")}
                      value={formatVolume(
                        completionSummary.totalVolumeKg,
                        weightUnit,
                        language,
                      )}
                      countTo={displayVolume(
                        completionSummary.totalVolumeKg,
                        weightUnit,
                      )}
                      formatCount={(value) =>
                        `${formatDisplayNumber(Math.round(value), language)} ${weightUnit}`
                      }
                      animate={!reduceMotion}
                      colors={colors}
                      wide
                    />
                  )}
                  {!!completionSummary.completedCardioCount && (
                    <SummaryMetric
                      label="Cardio"
                      value={formatWorkoutClock(
                        completionSummary.cardioDurationSeconds ?? 0,
                      )}
                      colors={colors}
                    />
                  )}
                  {completionSummary.cardioDistanceKm !== undefined && (
                    <SummaryMetric
                      label={t("Strecke", "Distance", "Dystans")}
                      value={`${formatHistoryVolume(completionSummary.cardioDistanceKm, language === "de" ? "de-DE" : language === "pl" ? "pl-PL" : "en-US")} km`}
                      colors={colors}
                    />
                  )}
                </View>
                {completionSummary.completedSets > 0 && (
                  <>
                    <View
                      testID="workout-summary-achievements"
                      style={{
                        marginTop: 16,
                        paddingTop: 14,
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
                  </>
                )}
              </Animated.View>

              {completionRecords.length ? (
                <View
                  testID="workout-finish-records"
                  style={{
                    marginTop: 12,
                    borderRadius: ZAYMAX_DESIGN.radius.card,
                    borderCurve: "continuous",
                    backgroundColor: ZAYMAX_DESIGN.colors.surface,
                    paddingHorizontal: 16,
                    paddingVertical: 6,
                  }}
                >
                  <Text
                    style={{
                      ...ZAYMAX_DESIGN.typography.caption,
                      marginTop: 8,
                      marginBottom: 2,
                      color: colors.muted,
                    }}
                  >
                    {completionRecords.length === 1
                      ? t(
                          "Neues Höchstgewicht",
                          "New top weight",
                          "Nowy najwyższy ciężar",
                        )
                      : t(
                          `${completionRecords.length} neue Höchstgewichte`,
                          `${completionRecords.length} new top weights`,
                          `Nowe najwyższe ciężary: ${completionRecords.length}`,
                        )}
                  </Text>
                  {completionRecords.map((record, index) => (
                    <Animated.View
                      key={record.exerciseId}
                      testID="workout-finish-record"
                      entering={softFadeIn(reduceMotion, 560 + index * 90)}
                      style={{
                        minHeight: 48,
                        paddingVertical: 8,
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 10,
                        borderTopWidth: index ? StyleSheet.hairlineWidth : 0,
                        borderTopColor: colors.border,
                      }}
                    >
                      <IconSymbol
                        name="medal.fill"
                        size={18}
                        color={ZAYMAX_DESIGN.colors.accent}
                      />
                      <Text
                        style={{
                          ...ZAYMAX_DESIGN.typography.body,
                          flex: 1,
                          minWidth: 0,
                          color: colors.foreground,
                        }}
                      >
                        {record.name}
                      </Text>
                      <View style={{ alignItems: "flex-end" }}>
                        <Text
                          style={{
                            ...ZAYMAX_DESIGN.typography.body,
                            fontWeight: "600",
                            fontVariant: ["tabular-nums"],
                            color: colors.foreground,
                          }}
                        >
                          {formatVolume(record.weightKg, weightUnit, language)}
                        </Text>
                        <Text
                          style={{
                            ...ZAYMAX_DESIGN.typography.caption,
                            fontVariant: ["tabular-nums"],
                            color: ZAYMAX_DESIGN.colors.accent,
                          }}
                        >
                          +
                          {formatVolume(
                            record.weightKg - record.previousBestKg,
                            weightUnit,
                            language,
                          )}
                        </Text>
                      </View>
                    </Animated.View>
                  ))}
                </View>
              ) : null}

              <Animated.View
                entering={softFadeIn(reduceMotion, 520)}
                style={{ marginTop: 12 }}
              >
                <TrainingStreak chooseDays={false} />
              </Animated.View>
              <MotionPressable
                testID="workout-summary-share"
                accessibilityRole="button"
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
                  marginTop: 20,
                  paddingHorizontal: 14,
                  paddingVertical: 12,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 9,
                  borderRadius: ZAYMAX_DESIGN.radius.round,
                  borderCurve: "continuous",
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
                  style={{
                    ...ZAYMAX_DESIGN.typography.button,
                    color: colors.foreground,
                    flexShrink: 1,
                    textAlign: "center",
                  }}
                >
                  {t("Training teilen", "Share workout", "Udostępnij trening")}
                </Text>
              </MotionPressable>
              <MotionPressable
                testID="workout-summary-close"
                accessibilityRole="button"
                pressFeel="emphasis"
                accessibilityLabel={t(
                  "Zusammenfassung schließen",
                  "Close summary",
                )}
                onPress={() => {
                  hapticTap();
                  router.replace("/");
                }}
                style={({ pressed }) => ({
                  marginTop: 10,
                  borderRadius: ZAYMAX_DESIGN.radius.round,
                  borderCurve: "continuous",
                  backgroundColor: ZAYMAX_DESIGN.colors.action,
                  minHeight: 50,
                  paddingHorizontal: 14,
                  paddingVertical: 15,
                  alignItems: "center",
                  justifyContent: "center",
                  opacity: pressed ? 0.85 : 1,
                })}
              >
                <Text
                  style={{
                    ...ZAYMAX_DESIGN.typography.button,
                    color: ZAYMAX_DESIGN.colors.onAction,
                    textAlign: "center",
                  }}
                >
                  {t("Fertig", "Done")}
                </Text>
              </MotionPressable>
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
                {t("Story-Vorschau", "Story preview", "Podgląd relacji")}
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

function displayVolume(volumeKg: number, unit: WeightUnit) {
  const value = unit === "lbs" ? volumeKg * 2.20462 : volumeKg;
  return Number(value.toFixed(2));
}

function formatDisplayNumber(value: number, language: string) {
  const locale =
    language === "pl" ? "pl-PL" : language === "de" ? "de-DE" : "en-US";
  return formatHistoryVolume(value, locale);
}

function formatVolume(volumeKg: number, unit: WeightUnit, language: string) {
  return `${formatDisplayNumber(displayVolume(volumeKg, unit), language)} ${unit}`;
}

function SummaryMetric({
  label,
  value,
  colors,
  wide = false,
  accent = false,
  secondary = false,
  countTo,
  formatCount,
  animate = false,
}: {
  label: string;
  value: string;
  colors: any;
  wide?: boolean;
  accent?: boolean;
  secondary?: boolean;
  /** Numeric target to count up to once; `value` is shown when it lands. */
  countTo?: number;
  formatCount?: (value: number) => string;
  animate?: boolean;
}) {
  const { fontScale } = useWindowDimensions();
  const counting =
    animate && countTo !== undefined && formatCount !== undefined;
  const count = useCountUp(countTo ?? 0, counting);
  const shownValue =
    counting && count < (countTo ?? 0) ? formatCount!(count) : value;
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
          accessibilityLabel={counting ? `${label}: ${value}` : undefined}
        >
          {shownValue}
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

function ExerciseStepButton({
  direction,
  disabled,
  label,
  onPress,
  colors,
}: {
  direction: "previous" | "next";
  disabled: boolean;
  label: string;
  onPress: () => void;
  colors: any;
}) {
  return (
    <MotionPressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => {
        hapticSelection();
        onPress();
      }}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: ZAYMAX_DESIGN.radius.round,
        borderCurve: "continuous",
        opacity: disabled ? 0.2 : pressed ? 0.5 : 1,
      })}
    >
      <IconSymbol
        name={direction === "previous" ? "chevron.left" : "chevron.right"}
        size={20}
        color={colors.muted}
      />
    </MotionPressable>
  );
}

function QuietAction({
  testID,
  label,
  accessibilityLabel,
  disabled = false,
  onPress,
  colors,
}: {
  testID?: string;
  label: string;
  accessibilityLabel?: string;
  disabled?: boolean;
  onPress: () => void;
  colors: any;
}) {
  return (
    <MotionPressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 44,
        paddingHorizontal: 12,
        justifyContent: "center",
        opacity: disabled ? 0.3 : pressed ? 0.55 : 1,
      })}
    >
      <Text
        style={{
          ...ZAYMAX_DESIGN.typography.caption,
          color: colors.muted,
        }}
      >
        {label}
      </Text>
    </MotionPressable>
  );
}

function NumberField({
  stacked = false,
  fieldId,
  onInputFocusChange,
  label,
  caption,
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
  /** Full accessible name, e.g. "Gewicht (kg)". */
  label: string;
  /** Short unit shown under the number, e.g. "kg". */
  caption?: string;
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

  const { reduceMotion } = useGlassPreferences();
  const tickStyle = useValueTick(displayedValue, {
    enabled: !focused && !reduceMotion,
  });
  const length = (draft || "0").length;
  // Big when short (reps, "20"), stepping down so 7–8 character legacy
  // weights like "22046,23" still fit a 360 px two-column layout.
  const fontSize = length > 6 ? 24 : length > 4 ? 36 : length > 3 ? 48 : 60;

  const stepButton = (kind: "decrease" | "increase") => (
    <MotionPressable
      accessibilityRole="button"
      accessibilityLabel={`${label} ${
        kind === "decrease"
          ? t("verringern", "decrease")
          : t("erhöhen", "increase")
      }`}
      hitSlop={4}
      onPress={() => {
        hapticSelection();
        if (kind === "decrease") onDecrease?.();
        else onIncrease?.();
      }}
      style={({ pressed }) => [
        {
          width: 44,
          height: 44,
          alignItems: "center",
          justifyContent: "center",
          borderRadius: ZAYMAX_DESIGN.radius.round,
          borderCurve: "continuous",
          backgroundColor: ZAYMAX_DESIGN.colors.surfaceRaised,
          opacity: pressed ? 0.55 : 1,
        },
      ]}
    >
      <IconSymbol
        name={kind === "decrease" ? "minus" : "plus"}
        size={16}
        color={colors.foreground}
      />
    </MotionPressable>
  );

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
        alignItems: "center",
      }}
    >
      <Animated.View style={[{ width: "100%" }, tickStyle]}>
        <TextInput
          accessibilityLabel={label}
          value={draft}
          placeholder="0"
          placeholderTextColor={colors.muted}
          selectTextOnFocus
          maxLength={integer ? 3 : 8}
          maxFontSizeMultiplier={1.3}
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
                : normalized.replace(
                    ".",
                    usesDecimalComma(language) ? "," : ".",
                  ),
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
            width: "100%",
            minHeight: 72,
            paddingVertical: 4,
            borderRadius: ZAYMAX_DESIGN.radius.input,
            borderCurve: "continuous",
            backgroundColor: focused
              ? ZAYMAX_DESIGN.colors.surfaceRaised
              : "transparent",
            textAlign: "center",
            color: colors.foreground,
            fontSize,
            fontWeight: "600",
            letterSpacing: -1,
            fontVariant: ["tabular-nums"],
          }}
        />
      </Animated.View>
      {caption ? (
        <Text
          style={{
            ...ZAYMAX_DESIGN.typography.caption,
            color: colors.muted,
            marginTop: 2,
          }}
        >
          {caption}
        </Text>
      ) : null}
      {onDecrease && onIncrease ? (
        <View
          testID="active-number-controls"
          style={{ marginTop: 10, flexDirection: "row", gap: 12 }}
        >
          {stepButton("decrease")}
          {stepButton("increase")}
        </View>
      ) : null}
    </View>
  );
}

function ChipPop({
  done,
  reduceMotion,
  children,
}: {
  done: boolean;
  reduceMotion: boolean;
  children: ReactNode;
}) {
  const style = usePop(done, !reduceMotion);
  return <Animated.View style={style}>{children}</Animated.View>;
}
