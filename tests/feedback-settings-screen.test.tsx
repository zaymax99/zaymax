import { createRequire } from "node:module";
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import SettingsScreen from "../app/settings";

const { renderToStaticMarkup } = createRequire(import.meta.url)(
  "react-dom/server",
) as { renderToStaticMarkup: (node: React.ReactNode) => string };

type NativeProps = Record<string, unknown> & { children?: React.ReactNode };
const runtime = vi.hoisted(() => ({
  language: "de" as "de" | "en" | "pl",
  platform: { OS: "ios" },
  nodes: [] as {
    kind: string;
    props: NativeProps;
    style: Record<string, unknown>;
  }[],
  alert: vi.fn(),
  updateSettings: vi.fn(),
  refreshSettings: vi.fn(),
  playSound: vi.fn(),
  stopSounds: vi.fn(),
  requestPermission: vi.fn(),
  updateRestFeedback: vi.fn(),
  setHaptics: vi.fn(),
  refreshHaptics: vi.fn(),
  hapticTap: vi.fn(),
  setLanguage: vi.fn(),
  settingsTask: vi.fn(),
  widget: vi.fn(),
  hooks: [] as unknown[],
  hookIndex: 0,
  focusEffect: null as null | (() => void | (() => void)),
  generation: 0,
}));

vi.mock("@/lib/streak-widget", () => ({
  clearStreakWidget: vi.fn(async () => "unsupported"),
  updateStreakWidget: vi.fn(async () => "unsupported"),
}));
vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  useState: (initial: unknown) => {
    const index = runtime.hookIndex++;
    if (!(index in runtime.hooks))
      runtime.hooks[index] =
        typeof initial === "function" ? initial() : initial;
    return [
      runtime.hooks[index],
      (value: unknown) => {
        runtime.hooks[index] =
          typeof value === "function" ? value(runtime.hooks[index]) : value;
      },
    ];
  },
  useRef: (initial: unknown) => {
    const index = runtime.hookIndex++;
    if (!(index in runtime.hooks)) runtime.hooks[index] = { current: initial };
    return runtime.hooks[index];
  },
  useCallback: (callback: unknown) => callback,
}));

vi.mock("react-native", async () => {
  const { createElement } = await import("react");
  const primitive =
    (kind: string, tag = "div") =>
    (props: NativeProps) => {
      const style = flattenStyle(props.style);
      runtime.nodes.push({ kind, props, style });
      return createElement(
        tag,
        {
          role: props.accessibilityRole,
          "aria-label": props.accessibilityLabel,
          "data-testid": props.testID,
        },
        props.children,
      );
    };
  return {
    Alert: { alert: runtime.alert },
    Platform: runtime.platform,
    ScrollView: primitive("ScrollView"),
    Text: primitive("Text", "span"),
    View: primitive("View"),
    Pressable: primitive("Pressable", "button"),
    StyleSheet: { hairlineWidth: 1 },
    useWindowDimensions: () => ({ fontScale: 1 }),
  };
});
vi.mock("expo-router", () => ({
  useFocusEffect: (callback: () => void | (() => void)) => {
    runtime.focusEffect = callback;
  },
  useRouter: () => ({
    dismissAll: vi.fn(),
    push: vi.fn(),
    replace: vi.fn(),
  }),
}));
vi.mock("@/lib/app-alert", () => ({ Alert: { alert: runtime.alert } }));
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: { getAllKeys: vi.fn(), multiRemove: vi.fn() },
}));
vi.mock("@/components/glass-material", () => ({
  GlassMaterial: () => null,
}));
vi.mock("@/components/app-icon-picker", () => ({
  AppIconPicker: "AppIconPicker",
}));
vi.mock("@/components/glass-button", async () => ({
  GlassButton: (await import("react-native")).Pressable,
}));
vi.mock("@/components/gold-accent", () => ({ GoldAccent: () => null }));
vi.mock("@/components/screen-container", async () => ({
  ScreenContainer: (await import("react-native")).View,
}));
vi.mock("@/components/ui/icon-symbol", () => ({ IconSymbol: () => null }));
vi.mock("@/components/motion-pressable", async () => ({
  MotionPressable: (await import("react-native")).Pressable,
}));
vi.mock(
  "@/constants/zaymax-design",
  async () => import("../constants/zaymax-design"),
);
vi.mock("@/hooks/use-colors", () => ({
  useColors: () => ({
    background: "#070707",
    foreground: "#fff",
    primary: "#fff",
    muted: "#999",
    border: "#333",
  }),
}));
vi.mock("@/lib/i18n", async () => {
  const actual = await import("../lib/i18n");
  return {
    ...actual,
    useLanguage: () => ({
      language: runtime.language,
      t: (de: string, en: string, pl?: string) =>
        actual.translate(de, en, runtime.language, pl),
      setLanguage: runtime.setLanguage,
      applyStoredLanguage: vi.fn(),
    }),
  };
});
vi.mock(
  "@/lib/feedback-settings",
  async () => import("../lib/feedback-settings"),
);
vi.mock("@/lib/settings-updates", () => ({
  getSettingsDataGeneration: () => runtime.generation,
  refreshSettingsInOrder: runtime.refreshSettings,
  runSettingsUpdate: runtime.settingsTask,
  updateSettings: runtime.updateSettings,
  updateSettingsIfCurrent: async (
    patch: Record<string, unknown>,
    isCurrent: () => boolean,
  ) => {
    if (!isCurrent()) return false;
    await runtime.updateSettings(patch);
    return isCurrent();
  },
}));
vi.mock("@/lib/app-sounds", () => ({
  playAppSound: runtime.playSound,
  stopAppSounds: runtime.stopSounds,
}));
vi.mock("@/lib/rest-timer-notifications", () => ({
  requestRestTimerNotificationPermission: runtime.requestPermission,
  updateRestTimerFeedbackSettings: runtime.updateRestFeedback,
}));
vi.mock("@/lib/backup", () => ({
  createBackup: vi.fn(),
  createBackupSnapshot: vi.fn(),
  pickBackup: vi.fn(),
  restoreBackup: vi.fn(),
}));
vi.mock("@/lib/journal-tasks", () => ({
  runJournalTask: (task: () => Promise<unknown>) => task(),
}));
vi.mock("@/lib/local-data-operations", () => ({
  runLocalDataTask: (task: () => Promise<unknown>) => task(),
}));
vi.mock("@/lib/lock-screen-reminders", () => ({
  dismissAllLockScreenReminders: vi.fn(),
}));
vi.mock("@/lib/lock-screen-widget", () => ({
  updatePinnedNoteWidget: runtime.widget,
}));
vi.mock("@/lib/reminders", () => ({
  getPinnedLockScreenReminder: () => undefined,
  loadReminders: async () => [],
}));
vi.mock("@/lib/haptics", () => ({
  hapticAction: vi.fn(),
  hapticSuccess: vi.fn(),
  hapticTap: runtime.hapticTap,
  hapticWarning: vi.fn(),
  refreshHapticsSetting: runtime.refreshHaptics,
  setHapticsEnabled: runtime.setHaptics,
}));

function flattenStyle(style: unknown): Record<string, unknown> {
  if (typeof style === "function")
    return flattenStyle(style({ pressed: false }));
  if (Array.isArray(style))
    return Object.assign({}, ...style.map(flattenStyle));
  return style && typeof style === "object"
    ? (style as Record<string, unknown>)
    : {};
}

function renderSettings() {
  renderCurrentSettings();
  runtime.focusEffect?.();
  runtime.setHaptics.mockClear();
  return renderCurrentSettings();
}

function renderCurrentSettings() {
  runtime.nodes = [];
  runtime.hookIndex = 0;
  renderToStaticMarkup(<SettingsScreen />);
  return runtime.nodes;
}

function control(label: string) {
  const node = runtime.nodes.find(
    (entry) =>
      entry.kind === "Pressable" && entry.props.accessibilityLabel === label,
  );
  expect(node, label).toBeDefined();
  return node!;
}

async function press(label: string) {
  const onPress = control(label).props.onPress as () => unknown;
  onPress();
  for (let index = 0; index < 20; index += 1) await Promise.resolve();
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("React", React);
  runtime.language = "de";
  runtime.platform.OS = "ios";
  runtime.generation = 0;
  runtime.focusEffect = null;
  runtime.hooks = [];
  runtime.hookIndex = 0;
  runtime.updateSettings.mockResolvedValue(undefined);
  runtime.refreshSettings.mockImplementation(async (onLoaded) => {
    onLoaded({ restSeconds: 90, weightUnit: "kg" }, runtime.generation);
  });
  runtime.settingsTask.mockImplementation((task) => task());
  runtime.setLanguage.mockResolvedValue(undefined);
  runtime.widget.mockResolvedValue("updated");
  runtime.playSound.mockResolvedValue(undefined);
  runtime.requestPermission.mockResolvedValue(true);
  runtime.updateRestFeedback.mockResolvedValue(undefined);
  runtime.refreshHaptics.mockResolvedValue(undefined);
});
afterEach(() => vi.unstubAllGlobals());

describe("timer and sound settings screen", () => {
  it.each([
    "Pausenzeit 0:30 min",
    "Pfund",
    "English",
    "App-Sounds",
    "Auch bei gesperrtem Bildschirm",
  ])(
    "disables %s until the current settings snapshot arrives",
    async (label) => {
      runtime.refreshSettings.mockResolvedValue(undefined);
      renderSettings();
      expect(control(label).props.disabled).toBe(true);
      await press(label);
      expect(runtime.updateSettings).not.toHaveBeenCalled();
      expect(runtime.setLanguage).not.toHaveBeenCalled();
      expect(runtime.requestPermission).not.toHaveBeenCalled();
    },
  );

  it.each(["Pausenzeit 0:30 min", "Pfund", "English"])(
    "ignores delayed success/error feedback from an old focus for %s",
    async (label) => {
      for (const fails of [false, true]) {
        const save = deferred<void>();
        runtime.updateSettings.mockReturnValueOnce(save.promise);
        runtime.setLanguage.mockReturnValueOnce(save.promise);
        renderSettings();
        const cleanup = runtime.focusEffect?.();
        (control(label).props.onPress as () => void)();
        if (typeof cleanup === "function") cleanup();
        runtime.focusEffect?.();
        runtime.hapticTap.mockClear();
        runtime.alert.mockClear();
        if (fails) save.reject(new Error("storage full"));
        else save.resolve();
        for (let index = 0; index < 30; index += 1) await Promise.resolve();
        expect(runtime.hapticTap).not.toHaveBeenCalled();
        expect(runtime.alert).not.toHaveBeenCalled();
        runtime.updateSettings.mockReset().mockResolvedValue(undefined);
        runtime.setLanguage.mockReset().mockResolvedValue(undefined);
      }
    },
  );

  it.each(["Pausenzeit 0:30 min", "Pfund", "English"])(
    "ignores a stale data snapshot and its delayed errors for %s",
    async (label) => {
      const save = deferred<void>();
      runtime.updateSettings.mockReturnValueOnce(save.promise);
      runtime.setLanguage.mockReturnValueOnce(save.promise);
      renderSettings();
      (control(label).props.onPress as () => void)();
      runtime.generation += 1;
      save.reject(new Error("data replaced"));
      for (let index = 0; index < 30; index += 1) await Promise.resolve();
      expect(runtime.alert).not.toHaveBeenCalled();
      expect(runtime.hapticTap).not.toHaveBeenCalled();
      runtime.updateSettings.mockClear();
      runtime.setLanguage.mockClear();
      await press(label);
      expect(runtime.updateSettings).not.toHaveBeenCalled();
      expect(runtime.setLanguage).not.toHaveBeenCalled();
    },
  );

  it("does not run an obsolete language choice after waiting for the settings queue", async () => {
    const wait = deferred<void>();
    runtime.settingsTask.mockImplementation(async (task) => {
      await wait.promise;
      return task();
    });
    renderSettings();
    (control("English").props.onPress as () => void)();
    runtime.generation += 1;
    wait.resolve();
    for (let index = 0; index < 30; index += 1) await Promise.resolve();
    expect(runtime.setLanguage).not.toHaveBeenCalled();
    expect(runtime.widget).not.toHaveBeenCalled();
    expect(runtime.alert).not.toHaveBeenCalled();
  });

  it("offers a retry after a failed initial read and enables choices after retry", async () => {
    runtime.refreshSettings.mockRejectedValueOnce(new Error("read failed"));
    renderSettings();
    for (let index = 0; index < 20; index += 1) await Promise.resolve();
    expect(runtime.alert).toHaveBeenCalledWith(
      "Einstellung nicht gespeichert",
      expect.any(String),
      expect.any(Array),
    );
    const actions = runtime.alert.mock.calls[0][2] as {
      text: string;
      onPress?: () => void;
    }[];
    actions.find((action) => action.text === "Wiederholen")?.onPress?.();
    renderCurrentSettings();
    expect(control("Pfund").props.disabled).toBe(false);
    await press("Pfund");
    expect(runtime.updateSettings).toHaveBeenCalledWith({ weightUnit: "lbs" });
  });
  it("allows the back label to wrap next to its icon for larger text", () => {
    renderSettings();
    const label = runtime.nodes.find(
      (node) => node.props.testID === "settings-back-label",
    );
    expect(label?.style).toMatchObject({ flexShrink: 1, textAlign: "center" });
    expect(label?.props.numberOfLines).toBeUndefined();
    const surface = control("Zurück zu Heute").props.surfaceStyle;
    expect(surface).toMatchObject({
      paddingHorizontal: 14,
      paddingVertical: 10,
    });
  });

  it("persists the timer switch before cancelling any pending OS timer", async () => {
    renderSettings();
    const timer = control("Pausentimer");
    expect(timer.props.accessibilityRole).toBe("switch");
    expect(timer.props.accessibilityState).toEqual({
      checked: true,
      disabled: false,
    });
    await press("Pausentimer");
    expect(runtime.updateSettings).toHaveBeenCalledWith({
      restTimerEnabled: false,
    });
    expect(runtime.updateSettings.mock.invocationCallOrder[0]).toBeLessThan(
      runtime.updateRestFeedback.mock.invocationCallOrder[0],
    );
  });

  it("previews every theme from its own 44-point control without saving it", async () => {
    renderSettings();
    for (const [label, theme] of [
      ["Seide anhören", "silk"],
      ["Blüte anhören", "bloom"],
      ["Glas anhören", "glass"],
    ] as const) {
      const preview = control(label);
      expect(Number(preview.style.minHeight)).toBeGreaterThanOrEqual(44);
      await press(label);
      expect(runtime.playSound).toHaveBeenLastCalledWith(
        "restComplete",
        expect.objectContaining({ soundTheme: theme }),
        { preview: true },
      );
    }
    expect(runtime.updateSettings).not.toHaveBeenCalled();
  });

  it("stops current audio only after globally disabling saved sounds", async () => {
    renderSettings();
    await press("App-Sounds");
    expect(runtime.updateSettings).toHaveBeenCalledWith({
      soundsEnabled: false,
    });
    expect(runtime.updateSettings.mock.invocationCallOrder[0]).toBeLessThan(
      runtime.stopSounds.mock.invocationCallOrder[0],
    );
  });

  it("ignores a duplicate feedback tap while the first save is pending", async () => {
    const save = deferred<void>();
    runtime.updateSettings.mockReturnValueOnce(save.promise);
    renderSettings();
    const onPress = control("App-Sounds").props.onPress as () => void;

    onPress();
    onPress();

    expect(runtime.updateSettings).toHaveBeenCalledOnce();
    save.resolve();
    for (let index = 0; index < 20; index += 1) await Promise.resolve();
    expect(runtime.stopSounds).toHaveBeenCalledOnce();
  });

  it("persists a delayed choice without feedback on a route already left", async () => {
    const save = deferred<void>();
    runtime.updateSettings.mockReturnValueOnce(save.promise);
    renderSettings();
    const cleanup = runtime.focusEffect?.();
    runtime.hapticTap.mockClear();

    (control("App-Sounds").props.onPress as () => void)();
    if (typeof cleanup === "function") cleanup();
    save.resolve();
    for (let index = 0; index < 20; index += 1) await Promise.resolve();

    expect(runtime.updateSettings).toHaveBeenCalledWith({
      soundsEnabled: false,
    });
    expect(runtime.stopSounds).toHaveBeenCalledOnce();
    expect(runtime.hapticTap).not.toHaveBeenCalled();
  });

  it("keeps haptics independent from sounds and applies the switch after saving", async () => {
    renderSettings();
    const haptics = control("Haptisches Feedback");
    expect(haptics.props.accessibilityState).toEqual({
      checked: true,
      disabled: false,
    });
    await press("Haptisches Feedback");
    expect(runtime.updateSettings).toHaveBeenCalledWith({
      hapticsEnabled: false,
    });
    expect(runtime.stopSounds).not.toHaveBeenCalled();
    expect(runtime.updateSettings.mock.invocationCallOrder[0]).toBeLessThan(
      runtime.setHaptics.mock.invocationCallOrder[0],
    );
    expect(runtime.setHaptics).toHaveBeenCalledWith(false);
  });

  it("keeps background sound off when notification permission is denied", async () => {
    runtime.requestPermission.mockResolvedValue(false);
    renderSettings();
    await press("Auch bei gesperrtem Bildschirm");
    expect(runtime.requestPermission).toHaveBeenCalledOnce();
    expect(runtime.updateSettings).not.toHaveBeenCalledWith({
      soundRestInBackground: true,
    });
    expect(runtime.alert).toHaveBeenCalledWith(
      "Mitteilungen deaktiviert",
      expect.stringContaining("iOS-Einstellungen"),
    );
  });

  it("requests permission only on an explicit enable and persists when granted", async () => {
    renderSettings();
    expect(runtime.requestPermission).not.toHaveBeenCalled();
    await press("Auch bei gesperrtem Bildschirm");
    expect(runtime.requestPermission).toHaveBeenCalledOnce();
    expect(runtime.updateSettings).toHaveBeenCalledWith({
      soundRestInBackground: true,
    });
  });

  it("drops a permission response after local data was replaced and blocks duplicate requests", async () => {
    const permission = deferred<boolean>();
    runtime.requestPermission.mockReturnValueOnce(permission.promise);
    renderSettings();
    const onPress = control("Auch bei gesperrtem Bildschirm").props
      .onPress as () => void;
    onPress();
    onPress();
    expect(runtime.requestPermission).toHaveBeenCalledOnce();

    runtime.generation += 1;
    permission.resolve(true);
    for (let index = 0; index < 20; index += 1) await Promise.resolve();

    expect(runtime.updateSettings).not.toHaveBeenCalledWith({
      soundRestInBackground: true,
    });
  });

  it("disables the background control on web without requesting permission", () => {
    runtime.platform.OS = "web";
    renderSettings();
    expect(control("Auch bei gesperrtem Bildschirm").props.disabled).toBe(true);
    expect(runtime.requestPermission).not.toHaveBeenCalled();
  });

  it("keeps failed saves rolled back and leaves pending timers untouched", async () => {
    runtime.updateSettings.mockRejectedValueOnce(new Error("storage full"));
    renderSettings();
    await press("Pausentimer");
    expect(runtime.updateRestFeedback).not.toHaveBeenCalled();
    expect(runtime.alert).toHaveBeenCalledWith(
      "Einstellung nicht gespeichert",
      expect.any(String),
    );
  });

  it("persists opt-in, intensity and individual smart progression switches", async () => {
    renderSettings();
    expect(control("Smart Progression").props.accessibilityState).toMatchObject(
      { checked: false },
    );
    await press("Smart Progression");
    renderCurrentSettings();
    expect(control("Smart Progression").props.accessibilityState).toMatchObject(
      { checked: true },
    );
    await press("Ambitioniert");
    renderCurrentSettings();
    await press("Cardio");
    expect(runtime.updateSettings).toHaveBeenLastCalledWith({
      smartProgression: {
        enabled: true,
        mode: "ambitious",
        strength: true,
        cardio: false,
      },
    });
    renderCurrentSettings();
    await press("Smart Progression");
    expect(runtime.updateSettings).toHaveBeenLastCalledWith({
      smartProgression: {
        enabled: false,
        mode: "ambitious",
        strength: true,
        cardio: false,
      },
    });
  });

  it.each([
    [
      "de",
      "Pausentimer",
      "App-Sounds",
      "Haptisches Feedback",
      "Auch bei gesperrtem Bildschirm",
    ],
    [
      "en",
      "Rest timer",
      "App sounds",
      "Haptic feedback",
      "Also while the screen is locked",
    ],
    [
      "pl",
      "Minutnik przerwy",
      "Dźwięki aplikacji",
      "Wibracje haptyczne",
      "Także przy zablokowanym ekranie",
    ],
  ] as const)(
    "renders complete %s labels",
    (language, timer, sounds, haptics, background) => {
      runtime.language = language;
      renderSettings();
      expect(control(timer)).toBeDefined();
      expect(control(sounds)).toBeDefined();
      expect(control(haptics)).toBeDefined();
      expect(control(background)).toBeDefined();
    },
  );
});
