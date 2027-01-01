import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SettingsScreen from "../app/settings";

const mocks = vi.hoisted(() => ({
  platform: "ios",
  alert: vi.fn(),
  hapticSuccess: vi.fn(),
  cleanupInternalBackupFiles: vi.fn(),
  createBackup: vi.fn(),
  createBackupSnapshot: vi.fn(),
  pickBackup: vi.fn(),
  restoreBackup: vi.fn(),
  localTask: vi.fn(),
  journalTask: vi.fn(),
  setLanguage: vi.fn(),
  applyStoredLanguage: vi.fn(),
  loadReminders: vi.fn(),
  widget: vi.fn(),
  dismissNotifications: vi.fn(),
  getAllKeys: vi.fn(),
  multiRemove: vi.fn(),
  refreshHaptics: vi.fn(),
  router: { dismissAll: vi.fn(), replace: vi.fn(), push: vi.fn() },
}));
vi.mock("@/lib/streak-widget", () => ({
  clearStreakWidget: vi.fn(async () => "unsupported"),
  updateStreakWidget: vi.fn(async () => "unsupported"),
}));
vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  useState: (initial: unknown) => [initial, vi.fn()],
  useRef: (value: unknown) => ({ current: value }),
  useCallback: (callback: unknown) => callback,
}));
vi.mock("react-native", () => ({
  Alert: { alert: mocks.alert },
  Platform: {
    get OS() {
      return mocks.platform;
    },
  },
  ScrollView: "ScrollView",
  Text: "Text",
  View: "View",
  StyleSheet: { hairlineWidth: 0.5 },
  useWindowDimensions: () => ({ fontScale: 1 }),
}));
vi.mock("expo-router", () => ({
  useFocusEffect: (callback: () => unknown) => {
    callback();
  },
  useRouter: () => mocks.router,
}));
vi.mock("@/lib/app-alert", () => ({ Alert: { alert: mocks.alert } }));
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getAllKeys: mocks.getAllKeys,
    multiRemove: mocks.multiRemove,
  },
}));
vi.mock("@/components/glass-material", () => ({
  GlassMaterial: "GlassMaterial",
}));
vi.mock("@/components/app-icon-picker", () => ({
  AppIconPicker: "AppIconPicker",
}));
vi.mock("@/components/glass-button", () => ({ GlassButton: "GlassButton" }));
vi.mock("@/components/gold-accent", () => ({ GoldAccent: "GoldAccent" }));
vi.mock("@/components/screen-container", () => ({
  ScreenContainer: "ScreenContainer",
}));
vi.mock("@/components/ui/icon-symbol", () => ({ IconSymbol: "IconSymbol" }));
vi.mock("@/components/motion-pressable", () => ({
  MotionPressable: "MotionPressable",
}));
vi.mock(
  "@/constants/zaymax-design",
  async () => import("../constants/zaymax-design"),
);
vi.mock("@/hooks/use-colors", () => ({ useColors: () => ({}) }));
vi.mock("@/lib/haptics", () => ({
  hapticAction: vi.fn(),
  hapticSuccess: mocks.hapticSuccess,
  hapticTap: vi.fn(),
  hapticWarning: vi.fn(),
  refreshHapticsSetting: mocks.refreshHaptics,
  setHapticsEnabled: vi.fn(),
}));
vi.mock("@/lib/i18n", () => ({
  LANGUAGE_STORAGE_KEY: "zaymax.language.v1",
  useLanguage: () => ({
    language: "de",
    t: (de: string) => de,
    setLanguage: mocks.setLanguage,
    applyStoredLanguage: mocks.applyStoredLanguage,
  }),
}));
vi.mock("@/lib/settings-updates", () => ({
  getSettingsDataGeneration: () => 0,
  refreshSettingsInOrder: async (
    onLoaded: (settings: unknown, generation: number) => void,
  ) => {
    onLoaded({ restSeconds: 90, weightUnit: "kg" }, 0);
  },
  updateSettings: vi.fn(),
  updateSettingsIfCurrent: vi.fn(),
  runSettingsUpdate: (task: () => Promise<unknown>) => task(),
}));
vi.mock(
  "@/lib/feedback-settings",
  async () => import("../lib/feedback-settings"),
);
vi.mock("@/lib/app-sounds", () => ({
  playAppSound: vi.fn(),
  stopAppSounds: vi.fn(),
}));
vi.mock("@/lib/rest-timer-notifications", () => ({
  requestRestTimerNotificationPermission: vi.fn(),
  cancelRestTimerNotification: vi.fn(),
  updateRestTimerFeedbackSettings: vi.fn(),
}));
vi.mock("@/lib/journal-tasks", () => ({ runJournalTask: mocks.journalTask }));
vi.mock("@/lib/local-data-operations", () => ({
  runLocalDataTask: mocks.localTask,
}));
vi.mock("@/lib/backup", () => ({
  cleanupInternalBackupFiles: mocks.cleanupInternalBackupFiles,
  createBackup: mocks.createBackup,
  createBackupSnapshot: mocks.createBackupSnapshot,
  pickBackup: mocks.pickBackup,
  restoreBackup: mocks.restoreBackup,
}));
vi.mock("@/lib/lock-screen-reminders", () => ({
  dismissAllLockScreenReminders: mocks.dismissNotifications,
}));
vi.mock("@/lib/lock-screen-widget", () => ({
  updatePinnedNoteWidget: mocks.widget,
}));
vi.mock("@/lib/reminders", () => ({
  loadReminders: mocks.loadReminders,
  getPinnedLockScreenReminder: (notes: { text: string }[]) => notes[0],
}));

type Props = {
  children?: React.ReactNode;
  accessibilityLabel?: string;
  onPress?: () => unknown;
};
function buttons(node: React.ReactNode): React.ReactElement<Props>[] {
  return React.Children.toArray(node).flatMap((child) => {
    if (!React.isValidElement<Props>(child)) return [];
    return [child, ...buttons(child.props.children)];
  });
}
function press(screen: React.ReactNode, label: string) {
  const target = buttons(screen).find(
    (button) => button.props.accessibilityLabel === label,
  );
  expect(target, label).toBeDefined();
  return target!.props.onPress!();
}
async function settle() {
  for (let pass = 0; pass < 25; pass += 1) await Promise.resolve();
}
function confirm(text: string) {
  const choices = mocks.alert.mock.calls[0][2] as {
    text: string;
    onPress: () => Promise<void>;
  }[];
  return choices.find((choice) => choice.text === text)!.onPress;
}
beforeEach(() => {
  vi.resetAllMocks();
  mocks.platform = "ios";
  vi.stubGlobal("React", React);
  mocks.localTask.mockImplementation((task: () => Promise<unknown>) => task());
  mocks.journalTask.mockImplementation((task: () => Promise<unknown>) =>
    task(),
  );
  mocks.createBackup.mockResolvedValue("backup.json");
  mocks.cleanupInternalBackupFiles.mockResolvedValue(undefined);
  mocks.createBackupSnapshot.mockResolvedValue({ app: "Zaymax", data: {} });
  mocks.pickBackup.mockResolvedValue({ data: { "zaymax.language.v1": "pl" } });
  mocks.restoreBackup.mockResolvedValue(undefined);
  mocks.setLanguage.mockResolvedValue(undefined);
  mocks.loadReminders.mockResolvedValue([]);
  mocks.widget.mockResolvedValue("updated");
  mocks.dismissNotifications.mockResolvedValue(undefined);
  mocks.getAllKeys.mockResolvedValue(["zaymax.settings.v1", "unrelated-key"]);
  mocks.multiRemove.mockResolvedValue(undefined);
  mocks.refreshHaptics.mockResolvedValue(undefined);
});
afterEach(() => vi.unstubAllGlobals());

describe("settings data operation regressions", () => {
  it("takes the cross-domain lock for export and ignores rapid duplicate taps", async () => {
    const screen = SettingsScreen();
    press(screen, "Backup-Datei erstellen");
    press(screen, "Backup-Datei erstellen");
    await settle();
    expect(mocks.localTask).toHaveBeenCalledOnce();
    expect(mocks.createBackup).toHaveBeenCalledOnce();
    expect(mocks.createBackupSnapshot).toHaveBeenCalledOnce();
    expect(mocks.createBackup).toHaveBeenCalledWith({
      app: "Zaymax",
      data: {},
    });
    expect(mocks.alert).toHaveBeenLastCalledWith(
      "Backup-Export beendet",
      expect.stringContaining("Bei Abbruch wurde kein Backup gespeichert"),
    );
    expect(mocks.hapticSuccess).not.toHaveBeenCalled();
  });

  it("asks web users to verify the download instead of claiming it was saved", async () => {
    mocks.platform = "web";
    press(SettingsScreen(), "Backup-Datei erstellen");
    await settle();
    expect(mocks.alert).toHaveBeenLastCalledWith(
      "Backup-Export beendet",
      expect.stringContaining("Download von backup.json wurde vorbereitet"),
    );
    expect(mocks.hapticSuccess).not.toHaveBeenCalled();
  });

  it("does not offer restoration or label cleanup errors as an invalid backup", async () => {
    mocks.pickBackup.mockRejectedValue(new Error("cleanup-failed"));
    press(SettingsScreen(), "Backup-Datei laden");
    await settle();
    expect(mocks.restoreBackup).not.toHaveBeenCalled();
    expect(mocks.localTask).not.toHaveBeenCalled();
    expect(mocks.alert).toHaveBeenLastCalledWith(
      "Backup konnte nicht geladen werden",
      expect.stringContaining("Deine App-Daten wurden nicht verändert"),
    );
  });

  it("releases the data lock before opening a share sheet", async () => {
    let locked = false;
    mocks.localTask.mockImplementation(async (task: () => Promise<unknown>) => {
      locked = true;
      try {
        return await task();
      } finally {
        locked = false;
      }
    });
    mocks.createBackupSnapshot.mockImplementation(async () => {
      expect(locked).toBe(true);
      return { data: {} };
    });
    mocks.createBackup.mockImplementation(async () => {
      expect(locked).toBe(false);
      return "backup.json";
    });
    press(SettingsScreen(), "Backup-Datei erstellen");
    await settle();
    expect(mocks.createBackup).toHaveBeenCalledOnce();
  });

  it("restores exactly once, applies the committed language without rewriting it and drops old screens", async () => {
    const screen = SettingsScreen();
    press(screen, "Backup-Datei laden");
    await settle();
    const restore = confirm("Wiederherstellen");
    await Promise.all([restore(), restore()]);
    expect(mocks.restoreBackup).toHaveBeenCalledOnce();
    expect(mocks.localTask).toHaveBeenCalledWith(expect.any(Function), {
      replaceData: true,
    });
    expect(mocks.applyStoredLanguage).toHaveBeenCalledWith("pl");
    expect(mocks.setLanguage).not.toHaveBeenCalled();
    expect(mocks.router.dismissAll).toHaveBeenCalledOnce();
    expect(mocks.router.replace).toHaveBeenCalledWith("/");
    expect(mocks.refreshHaptics).toHaveBeenCalledOnce();
  });

  it("reports a committed restore with a widget warning, not a false restore failure", async () => {
    mocks.widget.mockResolvedValue("storage-unavailable");
    press(SettingsScreen(), "Backup-Datei laden");
    await settle();
    await confirm("Wiederherstellen")();
    expect(mocks.alert).toHaveBeenLastCalledWith(
      "Backup geladen",
      expect.stringContaining("Sperrbildschirm-Widget"),
    );
    expect(mocks.router.replace).toHaveBeenCalledWith("/");
  });

  it("keeps the language but discards stale editors when restoring storage fails", async () => {
    mocks.restoreBackup.mockRejectedValue(new Error("storage full"));
    press(SettingsScreen(), "Backup-Datei laden");
    await settle();
    await confirm("Wiederherstellen")();
    expect(mocks.applyStoredLanguage).not.toHaveBeenCalled();
    expect(mocks.router.dismissAll).toHaveBeenCalledOnce();
    expect(mocks.router.replace).toHaveBeenCalledWith("/");
    expect(mocks.widget).not.toHaveBeenCalled();
    expect(mocks.alert).toHaveBeenLastCalledWith(
      "Wiederherstellung fehlgeschlagen",
      expect.any(String),
    );
  });

  it("distinguishes a saved language from a failed widget synchronization", async () => {
    mocks.loadReminders.mockRejectedValue(new Error("read failed"));
    press(SettingsScreen(), "English");
    await settle();
    expect(mocks.setLanguage).toHaveBeenCalledWith("en");
    expect(mocks.journalTask).toHaveBeenCalledOnce();
    expect(mocks.alert).toHaveBeenLastCalledWith(
      "Gespeichert – Widget prüfen",
      expect.any(String),
    );
  });

  it("deletes only app keys once and does not re-create language storage after reset", async () => {
    const screen = SettingsScreen();
    const deleteButton = buttons(screen).find((button) =>
      button.props.accessibilityLabel?.includes("Alle lokalen"),
    );
    expect(deleteButton).toBeDefined();
    deleteButton!.props.onPress!();
    const remove = confirm("Löschen");
    await Promise.all([remove(), remove()]);
    expect(mocks.cleanupInternalBackupFiles).toHaveBeenCalledOnce();
    expect(
      mocks.cleanupInternalBackupFiles.mock.invocationCallOrder[0],
    ).toBeLessThan(mocks.multiRemove.mock.invocationCallOrder[0]);
    expect(mocks.multiRemove).toHaveBeenCalledOnce();
    expect(mocks.multiRemove).toHaveBeenCalledWith(["zaymax.settings.v1"]);
    expect(mocks.setLanguage).not.toHaveBeenCalled();
    expect(mocks.applyStoredLanguage).toHaveBeenCalledWith("de");
    expect(mocks.localTask).toHaveBeenCalledWith(expect.any(Function), {
      replaceData: true,
    });
    expect(mocks.refreshHaptics).toHaveBeenCalledOnce();
  });

  it("warns if reset cannot clear a widget because its native bridge is missing", async () => {
    mocks.widget.mockResolvedValue("requires-native-build");
    press(SettingsScreen(), "Alle lokalen Daten löschen");
    await confirm("Löschen")();
    expect(mocks.multiRemove).toHaveBeenCalledOnce();
    expect(mocks.alert).toHaveBeenLastCalledWith(
      "Erledigt",
      expect.stringContaining("Sperrbildschirm-Widget"),
    );
  });

  it("cleans internal files under the reset lock even when app storage is empty", async () => {
    let locked = false;
    mocks.localTask.mockImplementation(async (task: () => Promise<unknown>) => {
      locked = true;
      try {
        return await task();
      } finally {
        locked = false;
      }
    });
    mocks.getAllKeys.mockResolvedValue([]);
    mocks.cleanupInternalBackupFiles.mockImplementation(async () => {
      expect(locked).toBe(true);
    });
    press(SettingsScreen(), "Alle lokalen Daten löschen");
    expect(mocks.alert).toHaveBeenCalledWith(
      "Alle Daten löschen?",
      expect.stringContaining(
        "Selbst gespeicherte oder geteilte Backups bleiben erhalten",
      ),
      expect.any(Array),
      expect.any(Object),
    );
    await confirm("Löschen")();
    expect(mocks.cleanupInternalBackupFiles).toHaveBeenCalledOnce();
    expect(mocks.multiRemove).not.toHaveBeenCalled();
    expect(mocks.alert).toHaveBeenLastCalledWith(
      "Erledigt",
      expect.any(String),
    );
  });

  it("preserves app records and never reports success when internal cleanup fails", async () => {
    mocks.cleanupInternalBackupFiles.mockRejectedValue(
      new Error("file in use"),
    );
    press(SettingsScreen(), "Alle lokalen Daten löschen");
    await confirm("Löschen")();
    expect(mocks.getAllKeys).not.toHaveBeenCalled();
    expect(mocks.multiRemove).not.toHaveBeenCalled();
    expect(mocks.widget).not.toHaveBeenCalled();
    expect(mocks.applyStoredLanguage).not.toHaveBeenCalled();
    expect(mocks.alert).toHaveBeenLastCalledWith(
      "Daten nicht vollständig gelöscht",
      expect.any(String),
    );
    expect(mocks.alert.mock.calls.some(([title]) => title === "Erledigt")).toBe(
      false,
    );
  });
});
