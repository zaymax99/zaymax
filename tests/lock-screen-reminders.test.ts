import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  dismissAllLockScreenReminders,
  dismissLockScreenReminder,
  getPresentedLockScreenReminderIds,
  scheduleLockScreenReminder,
} from "../lib/lock-screen-reminders";

const notifications = vi.hoisted(() => ({
  getPermissionsAsync: vi.fn(),
  requestPermissionsAsync: vi.fn(),
  scheduleNotificationAsync: vi.fn(),
  cancelScheduledNotificationAsync: vi.fn(),
  dismissNotificationAsync: vi.fn(),
  getPresentedNotificationsAsync: vi.fn(),
  getAllScheduledNotificationsAsync: vi.fn(),
  setNotificationHandler: vi.fn(),
}));

vi.mock("expo-notifications", () => ({
  ...notifications,
  IosAuthorizationStatus: {
    NOT_DETERMINED: 0,
    DENIED: 1,
    AUTHORIZED: 2,
    PROVISIONAL: 3,
    EPHEMERAL: 4,
  },
}));
vi.mock("react-native", () => ({ Platform: { OS: "ios" } }));

describe("local Lock Screen journal reminders", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    notifications.getPermissionsAsync.mockResolvedValue({
      granted: true,
      canAskAgain: true,
      ios: { status: 2 },
    });
    notifications.scheduleNotificationAsync.mockResolvedValue("notification-1");
    notifications.cancelScheduledNotificationAsync.mockResolvedValue(undefined);
    notifications.dismissNotificationAsync.mockResolvedValue(undefined);
    notifications.getPresentedNotificationsAsync.mockResolvedValue([]);
    notifications.getAllScheduledNotificationsAsync.mockResolvedValue([]);
  });

  it("creates a silent local notification containing the selected note", async () => {
    await expect(
      scheduleLockScreenReminder("note-1", "Gym-Tasche mitnehmen", {
        title: "ZAYMAX · NOTIZ",
        subtitle: "Aus deinem Tagebuch",
      }),
    ).resolves.toEqual({
      status: "scheduled",
      identifier: "notification-1",
    });

    expect(notifications.scheduleNotificationAsync).toHaveBeenCalledWith({
      content: expect.objectContaining({
        title: "ZAYMAX · NOTIZ",
        subtitle: "Aus deinem Tagebuch",
        body: "Gym-Tasche mitnehmen",
        data: { type: "journal-note", reminderId: "note-1" },
        sound: false,
      }),
      trigger: null,
    });
  });

  it("does not schedule anything when notification permission is denied", async () => {
    notifications.getPermissionsAsync.mockResolvedValue({
      granted: false,
      canAskAgain: false,
      ios: { status: 1 },
    });

    await expect(
      scheduleLockScreenReminder("note-1", "Text", {
        title: "ZAYMAX · NOTIZ",
        subtitle: "Aus deinem Tagebuch",
      }),
    ).resolves.toEqual({ status: "denied" });
    expect(notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it("removes a reminder from both the schedule and Notification Center", async () => {
    await dismissLockScreenReminder("notification-1");

    expect(notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith(
      "notification-1",
    );
    expect(notifications.dismissNotificationAsync).toHaveBeenCalledWith(
      "notification-1",
    );
  });

  it("still dismisses a presented legacy note when cancelling the schedule throws synchronously", async () => {
    notifications.cancelScheduledNotificationAsync.mockImplementationOnce(
      () => {
        throw new Error("Native cancellation unavailable");
      },
    );
    await expect(
      dismissLockScreenReminder("legacy-note"),
    ).resolves.toBeUndefined();
    expect(notifications.dismissNotificationAsync).toHaveBeenCalledWith(
      "legacy-note",
    );
  });

  it("recognizes only presented Zaymax journal reminders", async () => {
    notifications.getPresentedNotificationsAsync.mockResolvedValue([
      {
        request: {
          identifier: "notification-1",
          content: { data: { type: "journal-note" } },
        },
      },
      {
        request: {
          identifier: "other-notification",
          content: { data: { type: "other" } },
        },
      },
    ]);

    await expect(getPresentedLockScreenReminderIds()).resolves.toEqual(
      new Set(["notification-1"]),
    );
  });

  it("cleans only journal notifications from both lists, deduplicating each list", async () => {
    notifications.getPresentedNotificationsAsync.mockResolvedValue([
      {
        request: {
          identifier: "shown",
          content: { data: { type: "journal-note" } },
        },
      },
      {
        request: {
          identifier: "shown",
          content: { data: { type: "journal-note" } },
        },
      },
      {
        request: {
          identifier: "rest",
          content: { data: { type: "rest-timer" } },
        },
      },
    ]);
    notifications.getAllScheduledNotificationsAsync.mockResolvedValue([
      { identifier: "scheduled", content: { data: { type: "journal-note" } } },
      { identifier: "rest", content: { data: { type: "rest-timer" } } },
    ]);
    await dismissAllLockScreenReminders();
    expect(notifications.dismissNotificationAsync.mock.calls).toEqual([
      ["shown"],
      ["scheduled"],
    ]);
    expect(notifications.cancelScheduledNotificationAsync.mock.calls).toEqual([
      ["shown"],
      ["scheduled"],
    ]);
  });

  it.each(["presented", "scheduled"])(
    "still cleans the readable notification list if the %s list fails",
    async (failedList) => {
      const failure = new Error("Native list unavailable");
      if (failedList === "presented") {
        notifications.getPresentedNotificationsAsync.mockRejectedValueOnce(
          failure,
        );
        notifications.getAllScheduledNotificationsAsync.mockResolvedValueOnce([
          {
            identifier: "remaining",
            content: { data: { type: "journal-note" } },
          },
        ]);
      } else {
        notifications.getAllScheduledNotificationsAsync.mockRejectedValueOnce(
          failure,
        );
        notifications.getPresentedNotificationsAsync.mockResolvedValueOnce([
          {
            request: {
              identifier: "remaining",
              content: { data: { type: "journal-note" } },
            },
          },
        ]);
      }
      await expect(dismissAllLockScreenReminders()).rejects.toThrow();
      expect(
        failedList === "presented"
          ? notifications.cancelScheduledNotificationAsync
          : notifications.dismissNotificationAsync,
      ).toHaveBeenCalledWith("remaining");
    },
  );

  it("reports native removal failures after attempting all remaining journal notifications", async () => {
    notifications.getPresentedNotificationsAsync.mockResolvedValueOnce([
      {
        request: {
          identifier: "first",
          content: { data: { type: "journal-note" } },
        },
      },
      {
        request: {
          identifier: "second",
          content: { data: { type: "journal-note" } },
        },
      },
    ]);
    notifications.dismissNotificationAsync.mockImplementationOnce(() => {
      throw new Error("Dismiss failed");
    });
    await expect(dismissAllLockScreenReminders()).rejects.toThrow();
    expect(notifications.dismissNotificationAsync).toHaveBeenCalledWith(
      "second",
    );
  });

  it("suppresses the OS foreground rest sound/banner to avoid doubling the app cue", async () => {
    vi.resetModules();
    const { configureLockScreenReminderHandler } =
      await import("../lib/lock-screen-reminders");
    configureLockScreenReminderHandler();
    const handler =
      notifications.setNotificationHandler.mock.lastCall?.[0]
        .handleNotification;
    expect(
      await handler({ request: { content: { data: { type: "rest-timer" } } } }),
    ).toEqual({
      shouldShowBanner: false,
      shouldShowList: false,
      shouldPlaySound: false,
      shouldSetBadge: false,
    });
    expect(
      await handler({
        request: { content: { data: { type: "journal-note" } } },
      }),
    ).toMatchObject({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
    });
  });
});
