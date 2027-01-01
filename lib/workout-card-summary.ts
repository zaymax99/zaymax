import type { AppLanguage } from "./i18n";
import type { Exercise } from "./workouts";

function polishCount(count: number, one: string, few: string, many: string) {
  if (count === 1) return one;
  const last = count % 10;
  const lastTwo = count % 100;
  return last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14) ? few : many;
}

/** Presentation only: summarize the whole plan, not just its first exercise. */
export function workoutCardSummary(
  exercises: readonly Pick<Exercise, "sets" | "kind">[],
  language: AppLanguage,
) {
  const exerciseCount = exercises.length;
  const setCount = exercises.reduce(
    (total, exercise) =>
      total + (exercise.kind === "cardio" ? 0 : exercise.sets),
    0,
  );
  const cardioCount = exercises.filter(
    (exercise) => exercise.kind === "cardio",
  ).length;
  if (cardioCount) {
    const parts = [
      language === "de"
        ? `${exerciseCount} ${exerciseCount === 1 ? "Übung" : "Übungen"}`
        : language === "pl"
          ? `${exerciseCount} ${polishCount(exerciseCount, "ćwiczenie", "ćwiczenia", "ćwiczeń")}`
          : `${exerciseCount} ${exerciseCount === 1 ? "exercise" : "exercises"}`,
    ];
    if (setCount)
      parts.push(
        language === "de"
          ? `${setCount} ${setCount === 1 ? "Satz" : "Sätze"}`
          : language === "pl"
            ? `${setCount} ${polishCount(setCount, "seria", "serie", "serii")}`
            : `${setCount} ${setCount === 1 ? "set" : "sets"}`,
      );
    parts.push(`${cardioCount} Cardio`);
    return parts.join(" · ");
  }
  if (language === "pl") {
    return `${exerciseCount} ${polishCount(exerciseCount, "ćwiczenie", "ćwiczenia", "ćwiczeń")} · ${setCount} ${polishCount(setCount, "seria", "serie", "serii")}`;
  }
  if (language === "en") {
    return `${exerciseCount} ${exerciseCount === 1 ? "exercise" : "exercises"} · ${setCount} ${setCount === 1 ? "set" : "sets"}`;
  }
  return `${exerciseCount} ${exerciseCount === 1 ? "Übung" : "Übungen"} · ${setCount} ${setCount === 1 ? "Satz" : "Sätze"}`;
}
