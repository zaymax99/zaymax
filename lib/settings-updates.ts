import { createSerialTaskQueue } from "./serial-task-queue";
import {
  getWorkoutDataGeneration,
  loadSettings,
  saveSettings,
  type AppSettings,
} from "./workouts";

const settingsUpdates = createSerialTaskQueue();

export function getSettingsDataGeneration() {
  return getWorkoutDataGeneration();
}

export function updateSettings(patch: Partial<AppSettings>) {
  const generation = getSettingsDataGeneration();
  return runSettingsUpdate(async () => {
    if (generation !== getSettingsDataGeneration())
      throw new Error("settings-data-replaced");
    const current = await loadSettings();
    if (generation !== getSettingsDataGeneration())
      throw new Error("settings-data-replaced");
    await saveSettings({ ...current, ...patch });
  });
}

/**
 * Applies a choice only while its originating screen/data snapshot is current.
 * The checks run inside the settings queue so a completed backup replacement
 * cannot be followed by a stale permission response that rewrites the restore.
 */
export function updateSettingsIfCurrent(
  patch: Partial<AppSettings>,
  isCurrent: () => boolean,
) {
  return runSettingsUpdate(async () => {
    if (!isCurrent()) return false;
    const current = await loadSettings();
    if (!isCurrent()) return false;
    await saveSettings({ ...current, ...patch });
    return true;
  });
}

/** Deliver the snapshot before later queued choices can be persisted/displayed. */
export function refreshSettingsInOrder(
  onLoaded: (settings: AppSettings, generation: number) => void,
  isCurrent: () => boolean,
) {
  return runSettingsUpdate(async () => {
    if (!isCurrent()) return;
    const generation = getSettingsDataGeneration();
    const settings = await loadSettings();
    if (!isCurrent()) return;
    if (generation !== getSettingsDataGeneration())
      throw new Error("settings-data-replaced");
    onLoaded(settings, generation);
  });
}

export async function runSettingsUpdate<T>(task: () => Promise<T>): Promise<T> {
  let result!: T;
  await settingsUpdates.enqueue(async () => {
    result = await task();
  });
  return result;
}

export function finishPendingSettingsUpdates() {
  return runSettingsUpdate(async () => undefined);
}
