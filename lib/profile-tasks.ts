import { createSerialTaskQueue } from "./serial-task-queue";

export type ProfileTaskOptions = {
  /** Runs an authoritative import/delete and invalidates older UI operations. */
  replaceData?: boolean;
  /** Generation captured before opening a profile draft. */
  generation?: number;
};

type ReplacementListener = (generation: number) => void;

const profileTasks = createSerialTaskQueue();
const replacementListeners = new Set<ReplacementListener>();
let generation = 0;

export class ProfileTaskSupersededError extends Error {
  constructor() {
    super("Profile data was replaced before this operation completed");
    this.name = "ProfileTaskSupersededError";
  }
}

/** Capture this before opening a profile draft. */
export function getProfileGeneration() {
  return generation;
}

export function isProfileGenerationCurrent(value: number) {
  return value === generation;
}

/** Revalidates long-lived UI after an import or full local-data deletion. */
export function subscribeToProfileReplacement(listener: ReplacementListener) {
  replacementListeners.add(listener);
  return () => {
    replacementListeners.delete(listener);
  };
}

function notifyReplacement(nextGeneration: number) {
  replacementListeners.forEach((listener) => {
    try {
      listener(nextGeneration);
    } catch {
      // One listener must never prevent other screens from revalidating.
    }
  });
}

/**
 * Serializes manual profile and birthday-marker writes.
 *
 * Replacements invalidate once when they start and once when they finish.
 * This rejects old work plus work started by stale UI during the replacement.
 * Callers needing other data locks must acquire this lock last.
 */
export async function runProfileTask<T>(
  task: () => Promise<T>,
  options: ProfileTaskOptions = {},
): Promise<T> {
  const requestedGeneration = options.generation ?? generation;
  let result!: T;
  let completedGeneration: number | undefined;

  await profileTasks.enqueue(async () => {
    if (options.replaceData) {
      generation += 1;
      try {
        result = await task();
      } finally {
        // Also invalidate UI actions initiated while a replacement was running,
        // including a replacement that only partially completed before failing.
        generation += 1;
        completedGeneration = generation;
        notifyReplacement(generation);
      }
      return;
    }

    if (requestedGeneration !== generation) {
      throw new ProfileTaskSupersededError();
    }
    result = await task();
    if (requestedGeneration !== generation) {
      throw new ProfileTaskSupersededError();
    }
  });

  // A replacement queued behind this operation can start before this caller's
  // continuation resumes. Never report an obsolete operation as successful.
  if (options.replaceData) {
    if (completedGeneration !== generation) {
      throw new ProfileTaskSupersededError();
    }
  } else if (requestedGeneration !== generation) {
    throw new ProfileTaskSupersededError();
  }

  return result;
}
