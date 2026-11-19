import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

let notificationHandlerConfigured = false;

export type LockScreenReminderCopy = {
  title: string;
  subtitle: string;
};

export type ScheduleLockScreenReminderResult =
  | { status: "scheduled"; identifier: string }
  | { status: "denied" }
  | { status: "unsupported" };

export function configureLockScreenReminderHandler() {
  if (Platform.OS === "web" || notificationHandlerConfigured) return;
  Notifications.setNotificationHandler({
    handleNotification: async (notification) => ({
      // The visible workout plays its own short tone. Never double it with a
      // foreground OS banner/sound; iOS delivers the scheduled alert when locked.
      shouldShowBanner:
        notification?.request.content.data?.type !== "rest-timer",
      shouldShowList: notification?.request.content.data?.type !== "rest-timer",
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
  notificationHandlerConfigured = true;
}

function isNotificationPermissionGranted(
  status: Notifications.NotificationPermissionsStatus,
) {
  const iosStatus = status.ios?.status;
  return (
    status.granted ||
    iosStatus === Notifications.IosAuthorizationStatus.AUTHORIZED ||
    iosStatus === Notifications.IosAuthorizationStatus.PROVISIONAL ||
    iosStatus === Notifications.IosAuthorizationStatus.EPHEMERAL
  );
}

export async function scheduleLockScreenReminder(
  reminderId: string,
  text: string,
  copy: LockScreenReminderCopy,
): Promise<ScheduleLockScreenReminderResult> {
  if (Platform.OS !== "ios") return { status: "unsupported" };

  configureLockScreenReminderHandler();
  let permissions = await Notifications.getPermissionsAsync();
  if (
    !isNotificationPermissionGranted(permissions) &&
    permissions.canAskAgain
  ) {
    permissions = await Notifications.requestPermissionsAsync({
      ios: {
        allowAlert: true,
        allowBadge: false,
        allowSound: false,
      },
    });
  }
  if (!isNotificationPermissionGranted(permissions)) {
    return { status: "denied" };
  }

  const identifier = await Notifications.scheduleNotificationAsync({
    content: {
      title: copy.title,
      subtitle: copy.subtitle,
      body: text.slice(0, 500),
      data: { type: "journal-note", reminderId },
      sound: false,
    },
    trigger: null,
  });
  return { status: "scheduled", identifier };
}

export async function dismissLockScreenReminder(identifier: string) {
  if (Platform.OS !== "ios") return;
  await Promise.allSettled([
    Promise.resolve().then(() =>
      Notifications.cancelScheduledNotificationAsync(identifier),
    ),
    Promise.resolve().then(() =>
      Notifications.dismissNotificationAsync(identifier),
    ),
  ]);
}

export async function getPresentedLockScreenReminderIds() {
  if (Platform.OS !== "ios") return new Set<string>();
  const notifications = await Notifications.getPresentedNotificationsAsync();
  return new Set(
    notifications
      .filter(
        (notification) =>
          notification.request.content.data?.type === "journal-note",
      )
      .map((notification) => notification.request.identifier),
  );
}

export async function dismissAllLockScreenReminders() {
  if (Platform.OS !== "ios") return;
  const [presentedResult, scheduledResult] = await Promise.allSettled([
    Promise.resolve().then(() =>
      Notifications.getPresentedNotificationsAsync(),
    ),
    Promise.resolve().then(() =>
      Notifications.getAllScheduledNotificationsAsync(),
    ),
  ]);
  const presented =
    presentedResult.status === "fulfilled" ? presentedResult.value : [];
  const scheduled =
    scheduledResult.status === "fulfilled" ? scheduledResult.value : [];
  const identifiers = new Set([
    ...presented
      .filter(
        (notification) =>
          notification.request.content.data?.type === "journal-note",
      )
      .map((notification) => notification.request.identifier),
    ...scheduled
      .filter(
        (notification) => notification.content.data?.type === "journal-note",
      )
      .map((notification) => notification.identifier),
  ]);
  // Finish every available cleanup even when another native query fails. Check
  // both locations because a scheduled note may be delivered during this read.
  const cleanup = await Promise.allSettled(
    [...identifiers].flatMap((identifier) => [
      Promise.resolve().then(() =>
        Notifications.cancelScheduledNotificationAsync(identifier),
      ),
      Promise.resolve().then(() =>
        Notifications.dismissNotificationAsync(identifier),
      ),
    ]),
  );
  if (
    presentedResult.status === "rejected" ||
    scheduledResult.status === "rejected" ||
    cleanup.some((result) => result.status === "rejected")
  ) {
    // Settings can accurately warn that native cleanup was only partial after
    // reset/import; the single-note legacy helper intentionally stays best-effort.
    throw new Error("Some journal notifications could not be removed");
  }
}
