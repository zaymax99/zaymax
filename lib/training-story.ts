import type { AppLanguage } from "@/lib/i18n";

export type TrainingStoryData = {
  workoutTitle: string;
  exerciseCount: number;
  completedSets: number;
  durationSeconds: number;
  personalBestCount: number;
  skippedExerciseCount: number;
  completedCardioCount?: number;
  cardioDurationSeconds?: number;
  cardioDistanceKm?: number;
};

export function trainingStoryCopy(
  data: TrainingStoryData,
  language: AppLanguage,
) {
  const minutes = Math.max(1, Math.round(data.durationSeconds / 60));
  const hasCardio = (data.cardioDurationSeconds ?? 0) > 0;
  const cardioMinutes = new Intl.NumberFormat(
    language === "de" ? "de-DE" : language === "pl" ? "pl-PL" : "en-US",
    { maximumFractionDigits: 1 },
  ).format((data.cardioDurationSeconds ?? 0) / 60);
  const cardioDistance =
    data.cardioDistanceKm === undefined
      ? undefined
      : new Intl.NumberFormat(
          language === "de" ? "de-DE" : language === "pl" ? "pl-PL" : "en-US",
          { maximumFractionDigits: 2 },
        ).format(data.cardioDistanceKm);

  if (language === "de") {
    return {
      eyebrow: "TRAINING ABGESCHLOSSEN",
      minutes,
      minuteLabel: hasCardio ? "MIN GESAMT" : "MIN",
      cardioMinutes,
      cardioLabel: "Cardio · min",
      cardioSummary: `Cardio · ${cardioMinutes} min${cardioDistance === undefined ? "" : ` · ${cardioDistance} km`}`,
      cardioCompleteLabel: "Cardio abgeschlossen",
      exerciseLabel: data.exerciseCount === 1 ? "Übung" : "Übungen",
      setLabel: data.completedSets === 1 ? "Satz" : "Sätze",
      bestLabel:
        data.personalBestCount === 1
          ? "neue Bestleistung"
          : "neue Bestleistungen",
      skippedLabel: "heute übersprungen",
    };
  }

  if (language === "pl") {
    return {
      eyebrow: "TRENING UKOŃCZONY",
      minutes,
      minuteLabel: hasCardio ? "MIN ŁĄCZNIE" : "MIN",
      cardioMinutes,
      cardioLabel: "Cardio · min",
      cardioSummary: `Cardio · ${cardioMinutes} min${cardioDistance === undefined ? "" : ` · ${cardioDistance} km`}`,
      cardioCompleteLabel: "Cardio ukończone",
      exerciseLabel: data.exerciseCount === 1 ? "ćwiczenie" : "ćwiczeń",
      setLabel: data.completedSets === 1 ? "seria" : "serii",
      bestLabel: data.personalBestCount === 1 ? "nowy rekord" : "nowe rekordy",
      skippedLabel: "pominięto dzisiaj",
    };
  }

  return {
    eyebrow: "WORKOUT COMPLETE",
    minutes,
    minuteLabel: hasCardio ? "MIN TOTAL" : "MIN",
    cardioMinutes,
    cardioLabel: "Cardio · min",
    cardioSummary: `Cardio · ${cardioMinutes} min${cardioDistance === undefined ? "" : ` · ${cardioDistance} km`}`,
    cardioCompleteLabel: "Cardio complete",
    exerciseLabel: data.exerciseCount === 1 ? "exercise" : "exercises",
    setLabel: data.completedSets === 1 ? "set" : "sets",
    bestLabel:
      data.personalBestCount === 1 ? "new personal best" : "new personal bests",
    skippedLabel: "skipped today",
  };
}
