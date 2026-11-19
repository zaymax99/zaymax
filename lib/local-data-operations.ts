import { runSettingsUpdate } from "./settings-updates";
import { runJournalTask } from "./journal-tasks";
import { runWorkoutDataTask } from "./workouts";
import { runProfileTask } from "./profile-tasks";
import { cancelRestTimerNotification } from "./rest-timer-notifications";
import { stopAppSounds } from "./app-sounds";

/**
 * A consistent snapshot/replacement across the app's local-data domains.
 * Always acquire these locks in this order; callbacks use raw storage and must
 * not re-enter one of the domain queues. Replacements invalidate old editors,
 * timers and pending profile edits before touching storage.
 */
export function runLocalDataTask<T>(
  task: () => Promise<T>,
  options: { replaceData?: boolean } = {},
): Promise<T> {
  return runSettingsUpdate(() =>
    runJournalTask(
      () =>
        runWorkoutDataTask(
          () =>
            runProfileTask(async () => {
              if (options.replaceData) {
                stopAppSounds();
                await cancelRestTimerNotification();
              }
              return task();
            }, options),
          options,
        ),
      options,
    ),
  );
}
