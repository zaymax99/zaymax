import { useCallback, useRef, useState } from "react";
import { AppState } from "react-native";
import { useFocusEffect, useRouter, type Href } from "expo-router";

import {
  TrainingStreakCard,
  TrainingStreakTiles,
} from "@/components/training-streak-card";
import { getJournalGeneration } from "@/lib/journal-tasks";
import { updateStreakWidget } from "@/lib/streak-widget";
import {
  getWorkoutDataGeneration,
  loadWorkoutHistory,
  runWorkoutDataTask,
} from "@/lib/workouts";
import { loadTrainingStreakPlan } from "@/lib/training-streak-plan";
import {
  calculateTrainingStreak,
  localTrainingDate,
  type TrainingStreak as Streak,
} from "@/lib/training-streaks";

/** Refresh on focus, foreground, data replacement and local midnight. */
export function TrainingStreak({
  chooseDays = true,
  variant = "card",
}: {
  chooseDays?: boolean;
  variant?: "card" | "tiles";
}) {
  const router = useRouter();
  const [streak, setStreak] = useState<Streak | null>(null);
  const generation = useRef(0);
  const displayedContext = useRef({
    workout: getWorkoutDataGeneration(),
    journal: getJournalGeneration(),
    day: localTrainingDate(new Date()),
  });
  useFocusEffect(
    useCallback(() => {
      let active = true;
      let day = localTrainingDate(new Date());
      let workoutVersion = getWorkoutDataGeneration();
      let journalVersion = getJournalGeneration();
      if (
        displayedContext.current.workout !== workoutVersion ||
        displayedContext.current.journal !== journalVersion ||
        displayedContext.current.day !== day
      ) {
        // The tab may have been unfocused throughout a restore or midnight.
        // Never keep yesterday's/another backup's streak during the next read.
        setStreak(null);
      }
      async function refresh() {
        const request = ++generation.current;
        const workoutGeneration = getWorkoutDataGeneration();
        const journalGeneration = getJournalGeneration();
        try {
          // Do not hold one domain lock while acquiring the other.
          const [history, plan] = await Promise.all([
            runWorkoutDataTask(loadWorkoutHistory),
            loadTrainingStreakPlan(),
          ]);
          if (
            !active ||
            request !== generation.current ||
            workoutGeneration !== getWorkoutDataGeneration() ||
            journalGeneration !== getJournalGeneration()
          )
            return;
          displayedContext.current = {
            workout: workoutGeneration,
            journal: journalGeneration,
            day: localTrainingDate(new Date()),
          };
          const next = calculateTrainingStreak(history, plan);
          setStreak(next);
          // Mirror exactly what the app shows into the home-screen widget.
          // Best effort; unchanged payloads are skipped by the helper.
          void updateStreakWidget(next);
        } catch {
          if (active && request === generation.current) setStreak(null);
        }
      }
      function refreshIfChanged(force = false) {
        const nowDay = localTrainingDate(new Date());
        const nextWorkoutVersion = getWorkoutDataGeneration();
        const nextJournalVersion = getJournalGeneration();
        const replaced =
          workoutVersion !== nextWorkoutVersion ||
          journalVersion !== nextJournalVersion;
        if (!force && nowDay === day && !replaced) return;
        day = nowDay;
        workoutVersion = nextWorkoutVersion;
        journalVersion = nextJournalVersion;
        if (replaced) setStreak(null);
        // A read started during replacement may be invalidated on completion.
        // Observe both generation changes without polling unchanged storage.
        void refresh();
      }
      void refresh();
      const subscription = AppState.addEventListener("change", (state) => {
        if (state === "active") refreshIfChanged(true);
      });
      const interval = setInterval(() => refreshIfChanged(), 1000);
      return () => {
        active = false;
        generation.current += 1;
        subscription.remove();
        clearInterval(interval);
      };
    }, []),
  );
  if (!streak) return null;
  if (variant === "tiles")
    return (
      <TrainingStreakTiles
        streak={streak}
        onChooseDays={
          chooseDays
            ? () => router.push("/(tabs)/reminders" as Href)
            : undefined
        }
      />
    );
  return (
    <TrainingStreakCard
      compact
      streak={streak}
      onChooseDays={
        chooseDays ? () => router.push("/(tabs)/reminders" as Href) : undefined
      }
    />
  );
}
