import type { AppLanguage } from "./i18n";
import type { Workout } from "./workouts";

type WorkoutCopyIdentity = {
  id?: string;
  title?: string;
  exercises?: readonly { id?: string }[];
};

/** Copies only a stored template; session progress and history are separate. */
export function createWorkoutDuplicate(
  source: Workout,
  existing: readonly WorkoutCopyIdentity[],
  language: AppLanguage,
  createId: () => string,
  now = new Date(),
): Workout {
  const copyLabel =
    language === "pl" ? "Kopia" : language === "en" ? "Copy" : "Kopie";
  const titles = new Set(
    existing.flatMap((workout) =>
      typeof workout.title === "string"
        ? [workout.title.normalize("NFKC").trim().toLowerCase()]
        : [],
    ),
  );
  let number = 1;
  let title = `${source.title} (${copyLabel})`;
  while (titles.has(title.normalize("NFKC").trim().toLowerCase())) {
    number += 1;
    title = `${source.title} (${copyLabel} ${number})`;
  }
  const ids = new Set(
    existing.flatMap((workout) => [
      workout.id,
      ...(workout.exercises ?? []).map((exercise) => exercise.id),
    ]),
  );
  function newId() {
    const base = createId();
    let id = base;
    let suffix = 1;
    while (ids.has(id)) id = `${base}-${suffix++}`;
    ids.add(id);
    return id;
  }
  const timestamp = now.toISOString();
  return {
    id: newId(),
    title,
    createdAt: timestamp,
    updatedAt: timestamp,
    exercises: source.exercises.map((exercise) => ({
      id: newId(),
      name: exercise.name,
      ...(exercise.kind ? { kind: exercise.kind } : {}),
      ...(exercise.cardio ? { cardio: { ...exercise.cardio } } : {}),
      sets: exercise.sets,
      reps: exercise.reps,
      repsPerSet: [...exercise.repsPerSet],
      weightKg: exercise.weightKg,
      weightsPerSetKg: [...exercise.weightsPerSetKg],
      note: exercise.note,
    })),
  };
}
