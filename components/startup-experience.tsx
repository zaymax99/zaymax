import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRootNavigationState, useRouter } from "expo-router";
import { AppState, StyleSheet, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from "react-native-reanimated";

import { ZAYMAX_DESIGN } from "@/constants/zaymax-design";
import { GoldAccent } from "@/components/gold-accent";
import { useGlassPreferences } from "@/lib/glass-preferences";
import {
  COLD_START_BUDGET_MS,
  getStartupMotion,
  isReturningToApp,
} from "@/lib/startup-motion";
import {
  getWorkoutDataGeneration,
  loadActiveSession,
  loadWorkouts,
  runWorkoutDataTask,
} from "@/lib/workouts";

const wordmark = require("../assets/images/zaymax-wordmark.png");

type StartupPhase = "checking" | "intro" | "done";

export function StartupExperience({ startedAtMs }: { startedAtMs?: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const navigationState = useRootNavigationState();
  const { reduceMotion } = useGlassPreferences();
  const startedAt = useRef(startedAtMs ?? Date.now());
  const pathnameRef = useRef(pathname);
  const mountedRef = useRef(false);
  const restoreGeneration = useRef(0);
  const initialRestoreRef = useRef<Promise<boolean> | null>(null);
  const initialResultApplied = useRef(false);
  const introAllowed = useRef(AppState.currentState !== "background");
  const appStateRef = useRef(AppState.currentState);
  const hasBeenActive = useRef(AppState.currentState === "active");
  const hasBeenBackground = useRef(AppState.currentState === "background");
  const [phase, setPhase] = useState<StartupPhase>("checking");
  const logoOpacity = useSharedValue(0);
  const logoScale = useSharedValue(0.985);
  const accentOpacity = useSharedValue(0);
  const overlayOpacity = useSharedValue(1);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (phase === "done") return;
    // Slow storage or a cancelled native animation must never leave a black,
    // touch-blocking layer over an otherwise usable app. Session restoration
    // may finish later, with its existing navigation/data generation guards.
    const remaining = Math.max(
      0,
      COLD_START_BUDGET_MS - Math.max(0, Date.now() - startedAt.current),
    );
    const deadline = setTimeout(() => {
      introAllowed.current = false;
      setPhase("done");
    }, remaining);
    return () => clearTimeout(deadline);
  }, [phase]);

  useEffect(() => {
    if (pathnameRef.current !== pathname) restoreGeneration.current += 1;
    pathnameRef.current = pathname;
  }, [pathname]);

  const restoreActiveWorkout = useCallback(async () => {
    const generation = ++restoreGeneration.current;
    const dataGeneration = getWorkoutDataGeneration();
    const isCurrent = () =>
      mountedRef.current &&
      generation === restoreGeneration.current &&
      dataGeneration === getWorkoutDataGeneration() &&
      appStateRef.current !== "background";
    const [activeSession, workouts] = await runWorkoutDataTask(() =>
      Promise.all([loadActiveSession(), loadWorkouts()]),
    );
    if (!isCurrent() || !activeSession?.workoutId) return false;
    if (!workouts.some((workout) => workout.id === activeSession.workoutId)) {
      // Restore is read-only: an orphaned snapshot must never delete a newer
      // session. The active-workout lifecycle handles genuinely orphaned data.
      return false;
    }

    const currentSession = await runWorkoutDataTask(() => loadActiveSession());
    if (
      !isCurrent() ||
      currentSession?.workoutId !== activeSession.workoutId ||
      currentSession?.startedAt !== activeSession.startedAt
    )
      return false;

    if (!pathnameRef.current.startsWith("/workout/active/")) {
      router.replace({
        pathname: "/workout/active/[id]",
        params: { id: activeSession.workoutId },
      });
    }
    return true;
  }, [router]);

  useEffect(() => {
    if (!navigationState?.key || initialResultApplied.current) return;
    let cancelled = false;
    // Reuse the check across effect replays; never strand the splash in checking.
    initialRestoreRef.current ??= restoreActiveWorkout();
    void initialRestoreRef.current
      .then((restored) => {
        if (cancelled || initialResultApplied.current) return;
        initialResultApplied.current = true;
        setPhase(restored || !introAllowed.current ? "done" : "intro");
      })
      .catch(() => {
        if (cancelled || initialResultApplied.current) return;
        initialResultApplied.current = true;
        setPhase(introAllowed.current ? "intro" : "done");
      });

    return () => {
      cancelled = true;
    };
  }, [navigationState?.key, restoreActiveWorkout]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState) => {
      const returnedToForeground = isReturningToApp(
        appStateRef.current,
        nextState,
        hasBeenActive.current,
        hasBeenBackground.current,
      );
      appStateRef.current = nextState;
      if (nextState !== "active") restoreGeneration.current += 1;
      if (nextState === "background") hasBeenBackground.current = true;
      if (
        nextState !== "active" &&
        (hasBeenActive.current || hasBeenBackground.current)
      ) {
        introAllowed.current = false;
        setPhase("done");
      }
      if (nextState === "active") hasBeenActive.current = true;
      if (!returnedToForeground) return;

      introAllowed.current = false;
      setPhase("done");

      void restoreActiveWorkout().catch(() => {
        // Returning to the app must stay usable when local storage is busy.
      });
    });
    return () => subscription.remove();
  }, [restoreActiveWorkout]);

  useEffect(() => {
    if (phase !== "intro") return;
    const motion = getStartupMotion(
      Date.now() - startedAt.current,
      reduceMotion,
    );
    if (!motion) {
      setPhase("done");
      return;
    }
    const easing = Easing.out(Easing.cubic);
    logoOpacity.value = withDelay(
      motion.logoDelay,
      withTiming(1, { duration: motion.logoDuration, easing }),
    );
    logoScale.value = withDelay(
      motion.logoDelay,
      withTiming(1, { duration: motion.logoDuration, easing }),
    );
    accentOpacity.value = withDelay(
      motion.accentDelay,
      withSequence(
        withTiming(0.85, { duration: motion.accentInDuration, easing }),
        withTiming(0, { duration: motion.accentOutDuration, easing }),
      ),
    );
    overlayOpacity.value = withDelay(
      motion.fadeDelay,
      withTiming(0, { duration: motion.fadeDuration, easing }, (finished) => {
        if (finished) runOnJS(setPhase)("done");
      }),
    );

    return () => {
      cancelAnimation(logoOpacity);
      cancelAnimation(logoScale);
      cancelAnimation(accentOpacity);
      cancelAnimation(overlayOpacity);
    };
  }, [
    accentOpacity,
    logoOpacity,
    logoScale,
    overlayOpacity,
    phase,
    reduceMotion,
  ]);

  const logoStyle = useAnimatedStyle(() => ({
    opacity: logoOpacity.value,
    transform: [{ scale: logoScale.value }],
  }));
  const accentStyle = useAnimatedStyle(() => ({
    opacity: accentOpacity.value,
  }));
  const overlayStyle = useAnimatedStyle(() => ({
    opacity: overlayOpacity.value,
  }));

  if (phase === "done") return null;

  return (
    <Animated.View
      pointerEvents="auto"
      style={[styles.overlay, overlayStyle]}
      testID="cold-start-intro"
    >
      {phase === "intro" ? (
        <View style={styles.logoFrame}>
          <Animated.Image
            source={wordmark}
            resizeMode="contain"
            style={[styles.wordmark, logoStyle]}
          />
          <Animated.View style={[styles.accent, accentStyle]}>
            <GoldAccent />
          </Animated.View>
        </View>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 10_000,
    elevation: 100,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: ZAYMAX_DESIGN.colors.background,
  },
  logoFrame: {
    width: "60%",
    maxWidth: 260,
    aspectRatio: 588 / 111,
    alignItems: "center",
    justifyContent: "center",
  },
  wordmark: {
    ...StyleSheet.absoluteFillObject,
    width: "100%",
    height: "100%",
  },
  accent: {
    position: "absolute",
    // Keep 12 px of air below the wordmark with the 14 px symbol.
    bottom: -26,
  },
});
