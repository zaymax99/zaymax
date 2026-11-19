import { Platform } from "react-native";
import type * as NotificationApi from "expo-notifications";

import type { AppSettings } from "./workouts";
import type { AppLanguage } from "./i18n";
import { normalizeFeedbackSettings } from "./feedback-settings";
import { configureLockScreenReminderHandler } from "./lock-screen-reminders";
import { syncForegroundRestFeedback } from "./rest-timer-feedback";
import { stopAppSounds } from "./app-sounds";

export const REST_NOTIFICATION_ID = "zaymax-rest-timer";
let revision = 0;
let tail: Promise<void> = Promise.resolve();

async function api(): Promise<typeof NotificationApi | null> {
  if (Platform.OS === "web") return null;
  try {
    return await import("expo-notifications");
  } catch {
    return null;
  }
}

function permitted(status: NotificationApi.NotificationPermissionsStatus) {
  // iOS provisional authorization (3) only delivers quietly, without sounds.
  if (status.ios?.status === 3) return false;
  return status.granted || [2, 4].includes(status.ios?.status ?? -1);
}

/** Only call in response to the explicit background-sound setting. */
export async function requestRestTimerNotificationPermission() {
  const notifications = await api();
  if (!notifications) return false;
  try {
    if (Platform.OS === "android") {
      // Android 13 needs a channel before its notification permission dialog.
      await notifications.setNotificationChannelAsync("zaymax-rest-silk-v1", {
        name: "ZAYMAX · Rest timer",
        importance: notifications.AndroidImportance.DEFAULT,
        sound: "silk-rest-complete.wav",
        enableVibrate: false,
      });
    }
    let permission = await notifications.getPermissionsAsync();
    if (
      (!permitted(permission) || permission.ios?.allowsSound === false) &&
      permission.canAskAgain
    ) {
      permission = await notifications.requestPermissionsAsync({
        ios: { allowAlert: true, allowSound: true, allowBadge: false },
      });
    }
    return permitted(permission) && permission.ios?.allowsSound !== false;
  } catch {
    return false;
  }
}

type RestNotification = {
  endsAt: string;
  sessionId: string;
  settings: AppSettings;
  language: AppLanguage;
};
let activeRest: RestNotification | undefined;

/** One replaceable OS reminder; never leave a second timer behind. */
export function syncRestTimerNotification(
  input?: RestNotification,
): Promise<void> {
  activeRest =
    input &&
    normalizeFeedbackSettings(input.settings).restTimerEnabled &&
    Date.parse(input.endsAt) > Date.now()
      ? { ...input, settings: { ...input.settings } }
      : undefined;
  // The in-app cue survives leaving the workout screen, without requiring
  // notification permission or enabling Lock Screen sounds.
  syncForegroundRestFeedback(input);
  const request = ++revision;
  const next = tail.then(async () => {
    const notifications = await api();
    if (!notifications) return;
    await notifications.cancelScheduledNotificationAsync(REST_NOTIFICATION_ID);
    if (request !== revision || !input) return;
    const settings = normalizeFeedbackSettings(input.settings);
    if (
      !settings.restTimerEnabled ||
      !settings.soundsEnabled ||
      !settings.soundRestComplete ||
      !settings.soundRestInBackground
    )
      return;
    const end = Date.parse(input.endsAt);
    if (!Number.isFinite(end) || end <= Date.now()) return;
    const permission = await notifications.getPermissionsAsync();
    if (
      !permitted(permission) ||
      permission.ios?.allowsSound === false ||
      request !== revision
    )
      return;
    configureLockScreenReminderHandler();
    const sound = `${settings.soundTheme}-rest-complete.wav`;
    const channelId = `zaymax-rest-${settings.soundTheme}-v1`;
    if (Platform.OS === "android") {
      await notifications.setNotificationChannelAsync(channelId, {
        name: "ZAYMAX · Rest timer",
        importance: notifications.AndroidImportance.DEFAULT,
        sound,
        enableVibrate: false,
      });
    }
    if (request !== revision || end <= Date.now()) return;
    await notifications.scheduleNotificationAsync({
      identifier: REST_NOTIFICATION_ID,
      content: {
        title: "ZAYMAX",
        body:
          input.language === "de"
            ? "Deine Pause ist vorbei. Bereit für den nächsten Satz?"
            : input.language === "pl"
              ? "Przerwa minęła. Gotowy na kolejną serię?"
              : "Your rest is over. Ready for the next set?",
        sound,
        data: {
          type: "rest-timer",
          sessionId: input.sessionId,
          endsAt: input.endsAt,
        },
      },
      trigger: {
        type: notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(end),
        ...(Platform.OS === "android" ? { channelId } : {}),
      },
    });
    if (request !== revision)
      await notifications.cancelScheduledNotificationAsync(
        REST_NOTIFICATION_ID,
      );
  });
  // Notifications are supplementary: permission/OS failures never break training.
  tail = next.catch(() => undefined);
  return tail;
}

export function cancelRestTimerNotification() {
  return syncRestTimerNotification();
}

/** Apply sound choices to a running pause even while its workout screen is closed. */
export function updateRestTimerFeedbackSettings(patch: Partial<AppSettings>) {
  // Muting must not wait for a slow native notification operation.
  if (patch.soundsEnabled === false) stopAppSounds();
  return syncRestTimerNotification(
    activeRest
      ? { ...activeRest, settings: { ...activeRest.settings, ...patch } }
      : undefined,
  );
}
