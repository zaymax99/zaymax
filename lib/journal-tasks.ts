import { createSerialTaskQueue } from "./serial-task-queue";

const journalTasks = createSerialTaskQueue();
let generation = 0;

export function getJournalGeneration() {
  return generation;
}

export class JournalTaskSupersededError extends Error {
  constructor() {
    super("Journal data was replaced before this operation could start");
    this.name = "JournalTaskSupersededError";
  }
}

// Journal edits, backup replacement/deletion, and widget updates share one lock.
// Callers that also need the settings lock must acquire settings first. Do not
// nest runJournalTask calls: keep the entire read/modify/write in one task.
export async function runJournalTask<T>(
  task: () => Promise<T>,
  options: { replaceData?: boolean } = {},
): Promise<T> {
  const requestedGeneration = generation;
  let result!: T;
  await journalTasks.enqueue(async () => {
    if (options.replaceData) {
      generation += 1;
      try {
        result = await task();
      } finally {
        // Also reject actions queued from the previous UI while replacement
        // was in progress, including a replacement that only partially failed.
        generation += 1;
      }
    } else {
      if (requestedGeneration !== generation) {
        throw new JournalTaskSupersededError();
      }
      result = await task();
    }
  });
  return result;
}
