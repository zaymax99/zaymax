vi.mock("@/components/exercise-guide", () => ({ ExerciseGuide: () => null }));
import { createRequire } from "node:module";
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import WorkoutEditorScreen from "../app/workout/[id]";
import ActiveWorkoutScreen from "../app/workout/active/[id]";
import JournalScreen from "../app/(tabs)/reminders";
import SettingsScreen from "../app/settings";
import { ProfileBmiCard } from "../components/profile-bmi-card";
import { ProfileForm } from "../components/profile-form";
import { DEFAULT_FEEDBACK_SETTINGS } from "../lib/feedback-settings";
import type { Exercise } from "../lib/workouts";

vi.mock("@/lib/streak-widget", () => ({
  clearStreakWidget: vi.fn(async () => "unsupported"),
  updateStreakWidget: vi.fn(async () => "unsupported"),
}));
vi.mock("@/lib/workout-live-activity", () => ({
  startWorkoutActivity: vi.fn(async () => "unsupported"),
  updateWorkoutActivity: vi.fn(async () => "unsupported"),
  endWorkoutActivity: vi.fn(async () => "unsupported"),
}));
vi.mock("@/components/motion-presets", () => ({
  easeOut: () => undefined,
  slideIn: () => undefined,
  softFadeIn: () => undefined,
  popIn: () => undefined,
  useValueTick: () => ({}),
  usePop: () => ({}),
}));
vi.mock("@/lib/app-alert", async () => ({
  Alert: (await import("react-native")).Alert,
}));

vi.mock("@/lib/local-data-operations", () => ({
  runLocalDataTask: (task: () => Promise<unknown>) => task(),
}));

const { renderToStaticMarkup } = createRequire(import.meta.url)(
  "react-dom/server",
) as {
  renderToStaticMarkup: (node: React.ReactNode) => string;
};

type NativeProps = Record<string, unknown> & { children?: React.ReactNode };
type NativeNode = {
  kind: string;
  props: NativeProps;
  style: Record<string, unknown>;
};
const runtime = vi.hoisted(() => ({
  width: 320,
  fontScale: 1,
  language: "de" as "de" | "en" | "pl",
  seeds: new Map<number, unknown>(),
  stateIndex: 0,
  nodes: [] as NativeNode[],
  keyboardDismiss: vi.fn(),
}));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    // Seed real component state for SSR without invoking storage/device effects.
    useState: <T,>(initial: T | (() => T)) => {
      const index = runtime.stateIndex++;
      return actual.useState(
        runtime.seeds.has(index) ? (runtime.seeds.get(index) as T) : initial,
      );
    },
  };
});
vi.mock("react-native", async () => {
  const { createElement, Fragment } = await import("react");
  const primitive =
    (kind: string, tag = "div") =>
    (props: NativeProps) => {
      runtime.nodes.push({ kind, props, style: flattenStyle(props.style) });
      if (kind === "Modal" && !props.visible) return null;
      if (kind === "FlatList") {
        const data = props.data as unknown[];
        const renderItem = props.renderItem as (arg: {
          item: unknown;
          index: number;
        }) => React.ReactNode;
        return createElement(
          "div",
          null,
          props.ListHeaderComponent as React.ReactNode,
          data.length
            ? data.map((item, index) =>
                createElement(
                  Fragment,
                  { key: index },
                  renderItem({ item, index }),
                ),
              )
            : (props.ListEmptyComponent as React.ReactNode),
        );
      }
      if (tag === "input")
        return createElement("input", {
          "aria-label": props.accessibilityLabel as string,
          defaultValue: props.value as string,
        });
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
    View: primitive("View"),
    Text: primitive("Text", "span"),
    TextInput: primitive("TextInput", "input"),
    Pressable: primitive("Pressable", "button"),
    ScrollView: primitive("ScrollView"),
    FlatList: primitive("FlatList"),
    KeyboardAvoidingView: primitive("KeyboardAvoidingView"),
    Modal: primitive("Modal"),
    Keyboard: { dismiss: runtime.keyboardDismiss },
    PixelRatio: { get: () => 3 },
    Alert: { alert: vi.fn() },
    Platform: { OS: "ios" },
    StyleSheet: {
      create: (styles: unknown) => styles,
      hairlineWidth: 1,
      absoluteFill: {},
    },
    useWindowDimensions: () => ({
      width: runtime.width,
      height: 568,
      scale: 2,
      fontScale: runtime.fontScale,
    }),
  };
});
vi.mock("react-native-reanimated", async () => {
  const { View } = await import("react-native");
  const transition = {
    duration: () => undefined,
    delay: () => ({ duration: () => undefined }),
  };
  return {
    default: { View },
    FadeIn: transition,
    FadeInDown: transition,
    Layout: transition,
    useSharedValue: () => ({ value: 0 }),
    useAnimatedStyle: () => ({}),
    withDelay: vi.fn(),
    withTiming: vi.fn(),
  };
});
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 44, bottom: 34, left: 0, right: 0 }),
}));
vi.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ id: "new" }),
  useRouter: () => ({ back: vi.fn(), replace: vi.fn() }),
  useFocusEffect: vi.fn(),
}));
vi.mock("@react-native-async-storage/async-storage", () => ({ default: {} }));
vi.mock("@/lib/i18n", async () => {
  const actual = await import("../lib/i18n");
  return {
    ...actual,
    useLanguage: () => ({
      language: runtime.language,
      locale: actual.appLocaleForLanguage(runtime.language),
      t: (de: string, en: string, pl?: string) =>
        actual.translate(de, en, runtime.language, pl),
    }),
  };
});
vi.mock(
  "@/constants/zaymax-design",
  async () => import("../constants/zaymax-design"),
);
vi.mock("@/lib/workouts", async () => import("../lib/workouts"));
vi.mock("@/lib/workout-editor", async () => import("../lib/workout-editor"));
vi.mock(
  "@/lib/workout-duration",
  async () => import("../lib/workout-duration"),
);
vi.mock("@/lib/workout-history", async () => import("../lib/workout-history"));
vi.mock(
  "@/lib/workout-feedback",
  async () => import("../lib/workout-feedback"),
);
vi.mock("@/lib/journal-tasks", async () => import("../lib/journal-tasks"));
vi.mock(
  "@/lib/serial-task-queue",
  async () => import("../lib/serial-task-queue"),
);
vi.mock("expo-sharing", () => ({
  isAvailableAsync: vi.fn(),
  shareAsync: vi.fn(),
}));
vi.mock("react-native-view-shot", () => ({ captureRef: vi.fn() }));
vi.mock("@/components/training-story", () => ({
  TrainingStory: () => null,
  trainingStoryCaptureSize: vi.fn(),
}));
vi.mock("@/components/workout-rest-timer", () => ({
  WorkoutRestTimer: () => null,
}));
vi.mock("@/components/workout-rest-dock", () => ({
  WorkoutRestDock: () => null,
}));
vi.mock("@/components/training-streak", () => ({
  TrainingStreak: () => null,
}));
vi.mock("@/hooks/use-workout-input-editing", () => ({
  useWorkoutInputEditing: () => ({
    editingNumbers: false,
    onInputFocusChange: vi.fn(),
  }),
}));
vi.mock("@/lib/profile", async () => import("../lib/profile"));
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
vi.mock("@/lib/rest-timer-feedback", () => ({
  flushForegroundRestFeedback: vi.fn(),
}));
vi.mock("@/lib/profile-tasks", async () => import("../lib/profile-tasks"));
vi.mock("@/lib/reminders", async () => import("../lib/reminders"));
vi.mock("@/lib/settings-updates", () => ({
  finishPendingSettingsUpdates: vi.fn(),
  getSettingsDataGeneration: () => 0,
  refreshSettingsInOrder: vi.fn(),
  runSettingsUpdate: vi.fn(),
  updateSettings: vi.fn(),
  updateSettingsIfCurrent: vi.fn(),
}));
vi.mock("@/lib/backup", () => ({
  createBackup: vi.fn(),
  pickBackup: vi.fn(),
  restoreBackup: vi.fn(),
}));
vi.mock(
  "@/components/profile-form",
  async () => import("../components/profile-form"),
);
vi.mock(
  "@/components/profile-bmi-card",
  async () => import("../components/profile-bmi-card"),
);
vi.mock("@/lib/lock-screen-reminders", () => ({
  dismissLockScreenReminder: vi.fn(),
  dismissAllLockScreenReminders: vi.fn(),
}));
vi.mock("@/lib/lock-screen-widget", () => ({
  updatePinnedNoteWidget: vi.fn(),
}));
vi.mock("@/lib/haptics", () => ({
  hapticSelection: vi.fn(),
  hapticSuccess: vi.fn(),
  hapticTap: vi.fn(),
  hapticAction: vi.fn(),
  hapticWarning: vi.fn(),
  refreshHapticsSetting: vi.fn(),
  setHapticsEnabled: vi.fn(),
}));
vi.mock("@/lib/glass-preferences", () => ({
  useGlassPreferences: () => ({ reduceMotion: true }),
}));
vi.mock("@/hooks/use-colors", () => ({
  useColors: () => ({
    background: "#070707",
    foreground: "#FFFFFF",
    primary: "#FFFFFF",
    muted: "#999999",
    border: "#333333",
    error: "#F06D75",
  }),
}));
vi.mock("@/components/glass-material", () => ({ GlassMaterial: () => null }));
vi.mock("@/components/gold-accent", () => ({ GoldAccent: () => null }));
vi.mock("@/components/ui/icon-symbol", () => ({ IconSymbol: () => null }));
vi.mock("@/components/zaymax-wordmark", () => ({ ZaymaxWordmark: () => null }));
vi.mock("@/components/screen-container", async () => ({
  ScreenContainer: (await import("react-native")).View,
}));
vi.mock("@/components/motion-pressable", async () => ({
  MotionPressable: (await import("react-native")).Pressable,
}));
vi.mock("@/components/app-icon-picker", () => ({
  AppIconPicker: "AppIconPicker",
}));
vi.mock("@/components/scroll-edge-fade", () => ({
  ScrollEdgeFade: () => null,
}));
vi.mock("@/components/liquid-glass-surface", async () => ({
  LiquidGlassSurface: (await import("react-native")).View,
}));
vi.mock("@/components/glass-button", async () => ({
  GlassButton: (await import("react-native")).Pressable,
}));
vi.mock("@/components/keyboard-dismiss-button", async () => {
  const { createElement } = await import("react");
  const { View } = await import("react-native");
  return {
    KeyboardDismissButton: () =>
      createElement(View, { testID: "keyboard-dismiss-mock" }),
  };
});

function flattenStyle(style: unknown): Record<string, unknown> {
  if (typeof style === "function")
    return flattenStyle(style({ pressed: false }));
  if (Array.isArray(style))
    return Object.assign({}, ...style.map(flattenStyle));
  return style && typeof style === "object"
    ? (style as Record<string, unknown>)
    : {};
}
function render(node: React.ReactNode, seeds: unknown[] = []) {
  runtime.nodes = [];
  runtime.stateIndex = 0;
  runtime.seeds = new Map(seeds.map((value, index) => [index, value]));
  return renderToStaticMarkup(node);
}
function exercise(sets = 3): Exercise {
  return {
    id: "bench",
    name: "Bardzo długa nazwa ćwiczenia — wyciskanie na ławce z hantlami",
    sets,
    reps: 12,
    repsPerSet: Array(sets).fill(12),
    weightKg: 20.25,
    weightsPerSetKg: Array(sets).fill(20.25),
  };
}
function editor(sets = 3, draft = String(sets)) {
  return render(<WorkoutEditorScreen />, [
    "Długi plan treningowy",
    [exercise(sets)],
    { bench: draft },
    "kg",
    true,
    null,
    false,
  ]);
}
function nodes(kind: string) {
  return runtime.nodes.filter((node) => node.kind === kind);
}
function byTestId(id: string) {
  return runtime.nodes.filter((node) => node.props.testID === id);
}
function textNode(text: string) {
  return nodes("Text").find((node) => node.props.children === text)!;
}
const profile = {
  weightKg: 499.9,
  heightCm: 180,
  birthDate: "1999-01-10",
  onboardingCompleted: true,
};
const note = {
  id: "note",
  text: "Sehr lange Notiz mit allen Informationen, die auf dem Gerät sichtbar bleiben sollen.",
  createdAt: "2026-09-11T09:00:00Z",
  updatedAt: "2026-09-11T09:00:00Z",
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("React", React);
  runtime.width = 320;
  runtime.fontScale = 1;
  runtime.language = "de";
});
afterEach(() => vi.unstubAllGlobals());

describe("rendered editor at narrow widths and large type", () => {
  it.each(["de", "en", "pl"] as const)(
    "makes both numeric fields wider at 320 px in %s without hiding exercise names",
    (language) => {
      runtime.language = language;
      const html = editor();
      const rows = byTestId("editor-set-row");
      expect(rows).toHaveLength(3);
      for (const row of rows) {
        expect(row.style.flexWrap).toBe("wrap");
        const children = React.Children.toArray(
          row.props.children,
        ) as React.ReactElement<{ style: unknown }>[];
        expect(flattenStyle(children[0].props.style).width).toBe("100%");
        // 320 minus screen/card insets leaves 250 px; row padding and one gap
        // leave 112.5 px per field rather than the previous 85 px.
        const available = runtime.width - 40 - 28 - 2;
        const fieldWidth =
          (available -
            2 * Number(row.style.paddingHorizontal) -
            Number(row.style.gap)) /
          2;
        expect(fieldWidth).toBeGreaterThan(110);
      }
      expect(html).toContain(exercise().name);
      for (const input of nodes("TextInput"))
        expect(input.props.accessibilityLabel).toBeTruthy();
      const weights = nodes("TextInput").filter(
        (input) => input.props.keyboardType === "decimal-pad",
      );
      expect(weights).toHaveLength(3);
      expect(
        weights.every(
          (input) =>
            input.props.value === (language === "en" ? "20.25" : "20,25"),
        ),
      ).toBe(true);
    },
  );

  it("uses full-width values at large font sizes and preserves dynamic set counts/drafts", () => {
    runtime.width = 393;
    runtime.fontScale = 2;
    editor(20, "");
    expect(byTestId("editor-set-row")).toHaveLength(20);
    for (const row of byTestId("editor-set-row")) {
      const children = React.Children.toArray(
        row.props.children,
      ) as React.ReactElement<{ style: unknown }>[];
      expect(flattenStyle(children[1].props.style).flexBasis).toBe("100%");
      expect(flattenStyle(children[2].props.style).flexBasis).toBe("100%");
    }
    const count = nodes("TextInput").find(
      (input) => input.props.maxLength === 2,
    )!;
    expect(count.props.value).toBe("");
    expect(count.props.onBlur).toBeTypeOf("function");
    expect(count.style.flexShrink).not.toBe(1);
    for (const input of nodes("TextInput")) {
      expect(input.style.height).toBeUndefined();
      expect(Number(input.style.minHeight)).toBeGreaterThanOrEqual(42);
    }
  });

  it("retains compact normal-font rows on wider phones and reserves keyboard height only once", () => {
    runtime.width = 393;
    editor();
    expect(byTestId("editor-set-row")[0].style.flexWrap).toBe("nowrap");
    expect(nodes("KeyboardAvoidingView")[0].props.behavior).toBe("padding");
    expect(nodes("ScrollView")[0].props.automaticallyAdjustKeyboardInsets).toBe(
      false,
    );
    expect(nodes("ScrollView")[0].props.keyboardShouldPersistTaps).toBe(
      "handled",
    );
  });

  it("offers a 44 px arrow hit area and enough digits for two-decimal pound values", () => {
    editor();
    const moves = nodes("Pressable").filter((node) =>
      String(node.props.accessibilityLabel).includes("verschieben"),
    );
    expect(moves).toHaveLength(2);
    for (const button of moves) {
      expect(
        Number(button.style.width) + 2 * Number(button.props.hitSlop),
      ).toBeGreaterThanOrEqual(44);
      expect(button.props.accessibilityRole).toBe("button");
      expect(button.props.accessibilityState).toEqual({ disabled: true });
    }
    expect(
      nodes("TextInput")
        .filter((node) => node.props.keyboardType === "decimal-pad")
        .every((node) => Number(node.props.maxLength) >= "11023.10".length),
    ).toBe(true);
  });
});

describe("rendered profile and BMI layout", () => {
  it.each([1, 2])(
    "wraps the metric grid at font scale %i without ellipsizing stored values",
    (fontScale) => {
      runtime.fontScale = fontScale;
      const html = render(<ProfileBmiCard />, [profile, false]);
      expect(byTestId("profile-metrics")[0].style.flexWrap).toBe("wrap");
      const metrics = byTestId("profile-metric");
      expect(metrics).toHaveLength(3);
      expect(
        metrics.every(
          (node) =>
            Number(node.style.flexBasis) >= 96 * fontScale &&
            node.style.maxWidth === "100%",
        ),
      ).toBe(true);
      expect(textNode("499,9 kg").props.numberOfLines).toBeUndefined();
      expect(textNode("180 cm").props.numberOfLines).toBeUndefined();
      expect(html).toContain("154,3");
      // At 320 px, two regular metric cells fit (96 + 96 + 8 < 242),
      // while large-type cells wrap to one row each (192 + 192 + 8 > 242).
      const contentWidth = runtime.width - 40 - 36 - 2;
      const twoCellWidth = Number(metrics[0].style.flexBasis) * 2 + 8;
      expect(twoCellWidth < contentWidth).toBe(fontScale === 1);
    },
  );

  it("uses one keyboard avoidance strategy and keeps the dismissal button outside the resized modal", () => {
    render(<ProfileBmiCard />, [profile, true]);
    const keyboardView = nodes("KeyboardAvoidingView")[0];
    const scroll = nodes("ScrollView")[0];
    expect(keyboardView.props.behavior).toBe("padding");
    expect(scroll.props.automaticallyAdjustKeyboardInsets).toBe(false);
    expect(React.Children.count(keyboardView.props.children)).toBe(1);
    expect(byTestId("keyboard-dismiss-mock")).toHaveLength(1);
    expect(flattenStyle(scroll.props.contentContainerStyle)).toMatchObject({
      paddingTop: 64,
      paddingBottom: 54,
      flexGrow: 1,
    });
  });

  it.each(["de", "en", "pl"] as const)(
    "keeps profile units in normal flow and labels/errors accessible in %s",
    (language) => {
      runtime.language = language;
      runtime.fontScale = 2;
      render(
        <ProfileForm
          submitLabel="Speichern"
          onSubmit={vi.fn()}
          onCancel={vi.fn()}
        />,
        ["75.5", "180", "10.01.1999", "Validation error"],
      );
      for (const unit of ["kg", "cm"]) {
        expect(textNode(unit).style.position).toBeUndefined();
        expect(textNode(unit).style.flexShrink).toBe(0);
      }
      expect(textNode("Validation error").props.accessibilityRole).toBe(
        "alert",
      );
      const inputs = nodes("TextInput");
      expect(inputs).toHaveLength(3);
      expect(
        inputs.every(
          (input) =>
            Boolean(input.props.accessibilityLabel) &&
            input.style.minWidth === 0 &&
            input.style.flex === 1,
        ),
      ).toBe(true);
      expect(inputs[0].props.placeholder).toBe(
        language === "en" ? "75.5" : "75,5",
      );
      for (const button of nodes("Pressable"))
        expect(button.props.accessibilityRole).toBe("button");
    },
  );

  it("accepts only one profile save and blocks cancel while that save is pending", async () => {
    let release!: () => void;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    const onSubmit = vi.fn(() => pending);
    const onCancel = vi.fn();
    render(
      <ProfileForm
        submitLabel="Speichern"
        onSubmit={onSubmit}
        onCancel={onCancel}
      />,
      ["82", "181", "10.01.1999", "", false],
    );
    const [save, cancel] = nodes("Pressable");
    const pressSave = save.props.onPress as () => void;
    const pressCancel = cancel.props.onPress as () => void;

    pressSave();
    pressSave();
    pressCancel();
    expect(onSubmit).toHaveBeenCalledOnce();
    expect(onCancel).not.toHaveBeenCalled();

    release();
    for (let index = 0; index < 10; index += 1) await Promise.resolve();
    pressCancel();
    expect(onCancel).toHaveBeenCalledOnce();
  });
});

describe("rendered journal on small screens", () => {
  it.each(["de", "en", "pl"] as const)(
    "identifies each editable note by its actual content for screen readers in %s",
    (language) => {
      runtime.language = language;
      const second = { ...note, id: "second", text: "Eine andere Notiz" };
      render(<JournalScreen />, [[note, second]]);
      const editable = nodes("Pressable").filter(
        (node) => node.props.accessibilityHint,
      );
      expect(editable).toHaveLength(2);
      expect(String(editable[0].props.accessibilityLabel)).toContain(note.text);
      expect(String(editable[1].props.accessibilityLabel)).toContain(
        second.text,
      );
      expect(editable[0].props.accessibilityLabel).not.toBe(
        editable[1].props.accessibilityLabel,
      );
      for (const entry of editable) {
        expect(entry.props.accessibilityRole).toBe("button");
        expect(entry.props.onPress).toBeTypeOf("function");
      }
    },
  );
  it.each(["de", "en", "pl"] as const)(
    "keeps every weekday and both modal actions reachable by scrolling in %s",
    (language) => {
      runtime.language = language;
      runtime.fontScale = 2;
      render(<JournalScreen />, [[], [], ["monday"], true]);
      const scroll = byTestId("journal-days-scroll")[0];
      expect(scroll.kind).toBe("ScrollView");
      expect(flattenStyle(scroll.props.contentContainerStyle)).toMatchObject({
        flexGrow: 1,
        paddingTop: 66,
        paddingBottom: 56,
      });
      const days = nodes("Pressable").filter(
        (node) => node.props.accessibilityRole === "checkbox",
      );
      expect(days).toHaveLength(7);
      expect(days[0].props.accessibilityState).toEqual({ checked: true });
      for (const day of days) {
        expect(Number(day.style.minHeight)).toBeGreaterThanOrEqual(48);
        expect(day.style.height).toBeUndefined();
        const label = (
          React.Children.toArray(day.props.children)[0] as React.ReactElement<{
            style: unknown;
          }>
        ).props.style;
        expect(flattenStyle(label)).toMatchObject({ flex: 1, minWidth: 0 });
      }
      // Seven rows alone occupy 336 px; safe areas, headings and actions exceed
      // a 568 px screen. The ScrollView, not a fixed centered View, owns them all.
      expect(7 * 48 + 6 * 8 + 122 + 120).toBeGreaterThan(568);
      expect(scroll.props.children).toBeTruthy();
    },
  );

  it.each(["de", "en", "pl"] as const)(
    "wraps the entire widget action label beside an unshrunk delete target in %s",
    (language) => {
      runtime.language = language;
      runtime.fontScale = 2;
      render(<JournalScreen />, [[note]]);
      const widget = nodes("Pressable").find(
        (node) => node.props.accessibilityRole === "switch",
      )!;
      expect(widget.style).toMatchObject({
        flex: 1,
        minWidth: 0,
        paddingVertical: 10,
      });
      const label = React.Children.toArray(
        widget.props.children,
      )[1] as React.ReactElement<NativeProps>;
      expect(label.props.numberOfLines).toBeUndefined();
      expect(flattenStyle(label.props.style)).toMatchObject({
        flex: 1,
        minWidth: 0,
        textAlign: "center",
      });
      const deleteButton = nodes("Pressable").find(
        (node) =>
          node.style.width === 44 &&
          node.style.height === 44 &&
          node.style.flexShrink === 0,
      )!;
      expect(deleteButton.props.accessibilityRole).toBe("button");
      expect(String(label.props.children).length).toBeGreaterThan(20);
    },
  );

  it("dismisses the current keyboard before opening day selection and reports busy widgets consistently", () => {
    render(<JournalScreen />, [
      [note],
      [],
      [],
      false,
      0,
      "Draft",
      null,
      "another-note",
    ]);
    const widget = nodes("Pressable").find(
      (node) => node.props.accessibilityRole === "switch",
    )!;
    expect(widget.props.disabled).toBe(true);
    expect(widget.props.accessibilityState).toMatchObject({ disabled: true });
    const daySelection = nodes("Pressable").find(
      (node) => node.props.accessibilityLabel === "Trainingstage auswählen",
    )!;
    (daySelection.props.onPress as () => void)();
    expect(runtime.keyboardDismiss).toHaveBeenCalledOnce();
  });
});

describe("rendered settings with large text", () => {
  it.each(["de", "en", "pl"] as const)(
    "aligns settings rows and keeps sound previews compact with large type in %s",
    (language) => {
      runtime.language = language;
      runtime.width = 320;
      runtime.fontScale = 2;
      render(<SettingsScreen />);
      const switches = nodes("Pressable").filter(
        (node) => node.props.accessibilityRole === "switch",
      );
      expect(switches).toHaveLength(9);
      for (const row of switches) {
        expect(row.style).toMatchObject({
          minHeight: 52,
          paddingHorizontal: 0,
          backgroundColor: "transparent",
          alignItems: "center",
        });
        expect(row.style.height).toBeUndefined();
        const children = React.Children.toArray(
          row.props.children,
        ) as React.ReactElement<NativeProps>[];
        expect(flattenStyle(children[0].props.style)).toMatchObject({
          flex: 1,
          minWidth: 0,
        });
        expect(flattenStyle(children[1].props.style)).toMatchObject({
          width: 48,
          flexShrink: 0,
        });
      }
      for (const theme of ["silk", "bloom", "glass"]) {
        const row = byTestId(`settings-sound-row-${theme}`)[0];
        expect(row.style.alignItems).toBe("center");
        expect(row.style.height).toBeUndefined();
        const preview = byTestId(`settings-sound-preview-${theme}`)[0];
        expect(preview.style).toMatchObject({
          width: 44,
          height: 44,
          minHeight: 44,
          flexShrink: 0,
        });
        const children = React.Children.toArray(
          row.props.children,
        ) as React.ReactElement<NativeProps>[];
        expect(flattenStyle(children[0].props.style)).toMatchObject({
          minWidth: 0,
          flex: 1,
          minHeight: 56,
          backgroundColor: "transparent",
        });
      }
    },
  );

  it.each([
    ["de", 320, 1],
    ["en", 393, 2],
    ["pl", 320, 3],
  ] as const)(
    "keeps privacy directly above deletion with a 14-point gap in %s at %ipx / font scale %i",
    (language, width, fontScale) => {
      runtime.language = language;
      runtime.width = width;
      runtime.fontScale = fontScale;
      render(<SettingsScreen />);
      const privacy = byTestId("settings-privacy-action")[0];
      const deletion = byTestId("settings-delete-action")[0];
      expect(privacy).toBeDefined();
      expect(deletion).toBeDefined();
      expect(deletion.style.marginTop).toBe(14);
      // Natural height must grow with translated labels and accessibility text.
      for (const action of [privacy, deletion]) {
        expect(action.style.height).toBeUndefined();
        expect(action.style.position).not.toBe("absolute");
        expect(action.style.transform).toBeUndefined();
      }
      const actions = React.Children.toArray(
        nodes("ScrollView")[0].props.children,
      ).filter(React.isValidElement) as React.ReactElement<NativeProps>[];
      const privacyIndex = actions.findIndex(
        (action) => action.props.testID === "settings-privacy-action",
      );
      expect(privacyIndex).toBeGreaterThanOrEqual(0);
      expect(actions[privacyIndex + 1]?.props.testID).toBe(
        "settings-delete-action",
      );
    },
  );

  it.each([1, 2, 3])(
    "reflows language and rest choices at font scale %i",
    (fontScale) => {
      runtime.fontScale = fontScale;
      render(<SettingsScreen />);
      const languages = byTestId("settings-language-options")[0];
      const rests = byTestId("settings-rest-options")[0];
      expect(languages.style.flexWrap).toBe("wrap");
      expect(rests.style.flexWrap).toBe("wrap");
      const radioChoices = nodes("Pressable").filter(
        (node) => node.props.accessibilityRole === "radio",
      );
      // All 3 languages, 5 rest times, 2 units and 3 sound themes remain.
      expect(radioChoices).toHaveLength(13);
      const languageChoices = radioChoices.slice(0, 3);
      const restChoices = radioChoices.slice(3, 8);
      for (const option of languageChoices) {
        expect(option.style).toMatchObject({
          flexBasis: 72 * fontScale,
          flexGrow: 1,
          maxWidth: "100%",
          minWidth: 0,
        });
        expect(option.style.height).toBeUndefined();
        expect(Number(option.style.minHeight)).toBeGreaterThanOrEqual(44);
      }
      for (const option of restChoices) {
        expect(option.style).toMatchObject({
          flexBasis: 44 * fontScale,
          flexGrow: 1,
          maxWidth: "100%",
          minHeight: 44,
        });
        expect(option.style.height).toBeUndefined();
      }
      const contentWidth = runtime.width - 40 - 32 - 2;
      expect(
        3 * Number(languageChoices[0].style.flexBasis) + 16 <= contentWidth,
      ).toBe(fontScale === 1);
      expect(
        5 * Number(restChoices[0].style.flexBasis) + 24 <= contentWidth,
      ).toBe(fontScale === 1);
    },
  );
});

describe("rendered active workout responsive inputs and summary", () => {
  function active(
    summary = false,
    weightKg = 4999.99,
    options: { effort?: boolean; gains?: boolean } = {},
  ) {
    const item = exercise(1);
    const session = {
      workoutId: "new",
      startedAt: "2026-09-11T09:00:00Z",
      activeElapsedSeconds: 0,
      skippedExercises: {},
      completedSets: { bench: [false] },
      setValues: { bench: [{ reps: 999, weightKg }] },
      baselineSetValues: {
        bench: [
          {
            reps: options.gains ? 10 : 999,
            weightKg: options.gains ? 20 : weightKg,
          },
        ],
      },
      restSeconds: 90,
      restRemaining: 0,
    };
    const completed = summary
      ? {
          workoutTitle: "Training",
          exerciseCount: 1,
          completedSets: 3,
          durationSeconds: 3660,
          totalVolumeKg: 149999.7,
          improvementCount: 2,
          personalBestCount: 1,
          skippedExerciseCount: 0,
          effort: "normal",
        }
      : null;
    return render(<ActiveWorkoutScreen />, [
      72,
      DEFAULT_FEEDBACK_SETTINGS,
      { id: "new", title: "Training", exercises: [item] },
      session,
      null,
      false,
      0,
      3660,
      "kg",
      options.effort ?? false,
      false,
      false,
      false,
      false,
      completed,
      options.gains
        ? {
            exerciseId: "bench",
            setIndex: 0,
            repsGain: 989,
            weightGainKg: weightKg - 20,
            sequence: 1,
          }
        : null,
      // focus: null focuses the first open set.
      null,
    ]);
  }

  it.each(["de", "en", "pl"] as const)(
    "keeps effort choices readable and scrollable at 320px with large text in %s",
    (language) => {
      runtime.language = language;
      runtime.fontScale = 2;
      active(false, 4999.99, { effort: true });
      const choices = byTestId("workout-effort-option");
      expect(choices).toHaveLength(3);
      for (const choice of choices) {
        expect(choice.style).toMatchObject({
          flexWrap: "wrap",
          columnGap: 10,
          rowGap: 4,
          paddingVertical: 10,
        });
        expect(choice.style.height).toBeUndefined();
        const labels = React.Children.toArray(choice.props.children).filter(
          React.isValidElement,
        ) as React.ReactElement<{ style?: unknown; numberOfLines?: number }>[];
        expect(labels).toHaveLength(2);
        for (const label of labels) {
          expect(flattenStyle(label.props.style)).toMatchObject({
            flexShrink: 1,
            maxWidth: "100%",
          });
          expect(label.props.numberOfLines).toBeUndefined();
        }
      }
      expect(
        flattenStyle(nodes("ScrollView")[1].props.contentContainerStyle),
      ).toMatchObject({ paddingTop: 44, paddingBottom: 34, flexGrow: 1 });
    },
  );

  it.each([
    [320, 1],
    [393, 2],
  ] as const)(
    "shows improvement badges as plain rows inside a wrapping meta row at %ipx/font scale %i",
    (width, fontScale) => {
      runtime.width = width;
      runtime.fontScale = fontScale;
      active(false, 4999.99, { gains: true });
      for (const testID of ["active-set-gains", "active-progress-gains"]) {
        const badges = byTestId(testID);
        expect(badges).toHaveLength(1);
        expect(badges[0].style).toMatchObject({
          flexDirection: "row",
          alignItems: "center",
        });
        expect(badges[0].style.height).toBeUndefined();
        expect(badges[0].style.width).toBeUndefined();
      }
      // "Last time" and the set gains share a centred row that may wrap.
      expect(
        nodes("View").some(
          (node) =>
            node.style.flexWrap === "wrap" &&
            node.style.justifyContent === "center" &&
            React.Children.toArray(node.props.children).some(
              (child) =>
                React.isValidElement(child) &&
                (child.props as { testID?: string }).testID ===
                  "active-set-gains",
            ),
        ),
      ).toBe(true);
      // The quiet "skip today" action stays a full 44pt target and never clips.
      const skipLabel = textNode("Heute auslassen");
      expect(skipLabel.props.numberOfLines).toBeUndefined();
      const skip = byTestId("active-skip-exercise");
      expect(skip).toHaveLength(1);
      expect(skip[0].props.accessibilityRole).toBe("button");
      expect(skip[0].props.accessibilityLabel).toBe("Übung heute auslassen");
      expect(Number(skip[0].style.minHeight)).toBeGreaterThanOrEqual(44);
    },
  );

  it.each(["de", "en", "pl"] as const)(
    "stacks the big focus numbers and gives each the full 320 px column in %s",
    (language) => {
      runtime.language = language;
      active();
      expect(byTestId("active-set-fields")[0].style.flexDirection).toBe(
        "column",
      );
      const stepRows = byTestId("active-number-controls");
      expect(stepRows).toHaveLength(2);
      for (const row of stepRows) {
        // −/+ sit side by side under each big number.
        expect(row.style.flexDirection).toBe("row");
      }
      const numberInputs = nodes("TextInput");
      expect(numberInputs).toHaveLength(2);
      for (const input of numberInputs) {
        expect(input.style.height).toBeUndefined();
        expect(input.style.minHeight).toBe(72);
        expect(input.style.textAlign).toBe("center");
        expect(input.style.width).toBe("100%");
        expect(input.props.maxFontSizeMultiplier).toBe(1.3);
        expect(input.props.accessibilityLabel).toBeTruthy();
      }
      // Short unit captions under the numbers.
      expect(textNode("kg")).toBeDefined();
      const reps = numberInputs.find(
        (input) => input.props.keyboardType === "number-pad",
      )!;
      expect(reps.props.value).toBe("999");
      expect(reps.style.fontSize).toBe(60);
      const weight = numberInputs.find(
        (input) => input.props.keyboardType === "decimal-pad",
      )!;
      expect(weight.props.value).toBe(
        language === "en" ? "4999.99" : "4999,99",
      );
      expect(weight.props.maxLength).toBe(8);
      // Long values step down from 60 to 24 so they keep fitting.
      expect(weight.style.fontSize).toBe(24);
      const controls = nodes("Pressable").filter(
        (node) =>
          typeof node.props.accessibilityLabel === "string" &&
          [
            "verringern",
            "erhöhen",
            "decrease",
            "increase",
            "zmniejsz",
            "zwiększ",
          ].some((word) =>
            String(node.props.accessibilityLabel).toLowerCase().includes(word),
          ),
      );
      expect(controls).toHaveLength(4);
      expect(
        controls.every(
          (node) => node.style.width === 44 && node.style.height === 44,
        ),
      ).toBe(true);
    },
  );

  it.each([
    [393, 1, "row"],
    [393, 2, "column"],
  ] as const)(
    "uses %s px and font scale %s to choose %s fields",
    (width, fontScale, direction) => {
      runtime.width = width;
      runtime.fontScale = fontScale;
      active();
      expect(byTestId("active-set-fields")[0].style.flexDirection).toBe(
        direction,
      );
    },
  );

  it("keeps an eight-character legacy weight readable in the 360 px two-column layout", () => {
    runtime.width = 360;
    runtime.fontScale = 1.1;
    active(false, 22046.23);
    const weight = nodes("TextInput").find(
      (input) => input.props.keyboardType === "decimal-pad",
    )!;
    expect(byTestId("active-set-fields")[0].style.flexDirection).toBe("row");
    expect(weight.props.value).toBe("22046,23");
    // Longest step of the big-number scale.
    expect(weight.style.fontSize).toBe(24);
    // Screen gutter (2 × 20), set surface padding (2 × 12), field gap 8.
    const textWidth = (360 - 40 - 24 - 8) / 2;
    expect(textWidth).toBeGreaterThan(100);
    expect(
      8 * Number(weight.style.fontSize) * 0.65 * runtime.fontScale,
    ).toBeLessThan(textWidth);
  });

  it("uses non-conflicting flex longhands when responsive inputs switch between rows and columns", () => {
    for (const [width, fontScale, stacked] of [
      [393, 1, false],
      [320, 1, true],
      [393, 1, false],
      [393, 2, true],
    ] as const) {
      runtime.width = width;
      runtime.fontScale = fontScale;
      active();
      const fields = byTestId("active-number-field");
      expect(fields).toHaveLength(2);
      for (const field of fields) {
        expect(field.style).not.toHaveProperty("flex");
        expect(field.style).toMatchObject({
          flexGrow: stacked ? 0 : 1,
          flexBasis: stacked ? "auto" : 0,
          flexShrink: 0,
          width: stacked ? "100%" : undefined,
        });
      }
    }
  });

  it.each([1, 2])(
    "keeps summary cards within the available 234 px at font scale %s",
    (fontScale) => {
      runtime.fontScale = fontScale;
      active(true);
      expect(
        flattenStyle(nodes("ScrollView")[1].props.contentContainerStyle),
      ).toMatchObject({
        paddingTop: 44,
        paddingBottom: 34,
        flexGrow: 1,
      });
      const metrics = byTestId("workout-summary-metric");
      expect(metrics).toHaveLength(5);
      expect(
        metrics.every(
          (metric) =>
            metric.style.flexGrow === 1 && metric.style.maxWidth === "100%",
        ),
      ).toBe(true);
      if (fontScale === 1) {
        const basis =
          Number.parseFloat(String(metrics[0].style.flexBasis)) / 100;
        expect(2 * basis * 234 + 8).toBeLessThanOrEqual(234);
      } else {
        expect(
          metrics.every((metric) => metric.style.flexBasis === "100%"),
        ).toBe(true);
      }
    },
  );
});

describe("profile BMI legend at accessibility sizes", () => {
  it.each(["de", "en", "pl"] as const)(
    "keeps all four %s labels in independent flexible columns at 320 px",
    (language) => {
      runtime.language = language;
      runtime.width = 320;
      runtime.fontScale = 3;
      render(<ProfileBmiCard />, [profile, false]);
      const legend = byTestId("profile-bmi-scale-labels")[0];
      expect(legend).toBeDefined();
      expect(legend.style.height).toBeUndefined();
      const labels = React.Children.toArray(legend.props.children);
      expect(labels).toHaveLength(4);
      for (const child of labels) {
        const label = child as React.ReactElement<NativeProps>;
        expect(flattenStyle(label.props.style)).toMatchObject({
          flex: 1,
          minWidth: 0,
        });
        expect(label.props.numberOfLines).toBeUndefined();
        expect(label.props.allowFontScaling).not.toBe(false);
      }
    },
  );
});
