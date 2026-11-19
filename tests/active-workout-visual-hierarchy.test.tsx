import { createRequire } from "node:module";
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import ActiveWorkoutScreen from "../app/workout/active/[id]";
import { DEFAULT_FEEDBACK_SETTINGS } from "../lib/feedback-settings";
import { ZAYMAX_DESIGN } from "../constants/zaymax-design";

const { renderToStaticMarkup } = createRequire(import.meta.url)(
  "react-dom/server",
) as { renderToStaticMarkup: (node: React.ReactNode) => string };
const createWebDOMProps = createRequire(import.meta.url)(
  "react-native-web/dist/cjs/modules/createDOMProps",
) as (tag: string, props: Record<string, unknown>) => Record<string, unknown>;

type NativeProps = Record<string, unknown> & { children?: React.ReactNode };
type NativeNode = {
  kind: string;
  props: NativeProps;
  style: Record<string, unknown>;
};
const runtime = vi.hoisted(() => ({
  width: 320,
  fontScale: 1.5,
  language: "de" as "de" | "en" | "pl",
  reduceMotion: true,
  stateIndex: 0,
  seeds: [] as unknown[],
  nodes: [] as NativeNode[],
  stateChanges: [] as { index: number; value: unknown }[],
  replace: vi.fn(),
}));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useState: <T,>(initial: T | (() => T)) => {
      const index = runtime.stateIndex++;
      const [value, setValue] = actual.useState(
        index < runtime.seeds.length ? (runtime.seeds[index] as T) : initial,
      );
      return [
        value,
        (next: T) => {
          runtime.stateChanges.push({ index, value: next });
          setValue(next);
        },
      ];
    },
  };
});
vi.mock("react-native", async () => {
  const { createElement } = await import("react");
  const primitive =
    (kind: string, tag = "div") =>
    (props: NativeProps) => {
      runtime.nodes.push({ kind, props, style: flattenStyle(props.style) });
      if (kind === "Modal" && !props.visible) return null;
      if (tag === "input")
        return createElement("input", { defaultValue: props.value });
      return createElement(
        tag,
        { "data-testid": props.testID },
        props.children,
      );
    };
  return {
    Alert: { alert: vi.fn() },
    Modal: primitive("Modal"),
    PixelRatio: { get: () => 3 },
    Platform: { OS: "ios" },
    Pressable: primitive("Pressable", "button"),
    ScrollView: primitive("ScrollView"),
    View: primitive("View"),
    Text: primitive("Text", "span"),
    TextInput: primitive("TextInput", "input"),
    StyleSheet: {
      hairlineWidth: 1,
      absoluteFill: {},
      create: (value: unknown) => value,
    },
    useWindowDimensions: () => ({
      width: runtime.width,
      height: 568,
      scale: 3,
      fontScale: runtime.fontScale,
    }),
  };
});
vi.mock("react-native-reanimated", async () => {
  const { View } = await import("react-native");
  const transition = { duration: () => transition, delay: () => transition };
  return {
    default: { View },
    FadeInDown: transition,
    Layout: transition,
    useSharedValue: (value: unknown) => ({ value }),
    useAnimatedStyle: () => ({}),
    withDelay: vi.fn(),
    withSequence: vi.fn(),
    withTiming: vi.fn(),
  };
});
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 44, bottom: 34, left: 0, right: 0 }),
}));
vi.mock("expo-router", () => ({
  useFocusEffect: vi.fn(),
  useLocalSearchParams: () => ({ id: "workout" }),
  useRouter: () => ({
    replace: runtime.replace,
    back: vi.fn(),
    canGoBack: () => true,
  }),
}));
vi.mock("expo-sharing", () => ({
  isAvailableAsync: vi.fn(),
  shareAsync: vi.fn(),
}));
vi.mock("react-native-view-shot", () => ({
  captureRef: vi.fn(),
  releaseCapture: vi.fn(),
}));
vi.mock("@react-native-async-storage/async-storage", () => ({ default: {} }));
vi.mock("@/lib/workouts", async () => import("../lib/workouts"));
vi.mock(
  "@/lib/workout-feedback",
  async () => import("../lib/workout-feedback"),
);
vi.mock(
  "@/lib/feedback-settings",
  async () => import("../lib/feedback-settings"),
);
vi.mock(
  "@/lib/workout-duration",
  async () => import("../lib/workout-duration"),
);
vi.mock("@/lib/workout-history", async () => import("../lib/workout-history"));
vi.mock("@/lib/settings-updates", () => ({ refreshSettingsInOrder: vi.fn() }));
vi.mock("@/lib/app-sounds", () => ({ playAppSound: vi.fn() }));
vi.mock("@/lib/rest-timer-feedback", () => ({
  flushForegroundRestFeedback: vi.fn(),
}));
vi.mock("@/lib/rest-timer-notifications", () => ({
  cancelRestTimerNotification: vi.fn(),
  syncRestTimerNotification: vi.fn(),
}));
vi.mock("@/lib/haptics", () => ({
  hapticAction: vi.fn(),
  hapticSelection: vi.fn(),
  hapticSuccess: vi.fn(),
  hapticTap: vi.fn(),
  hapticWarning: vi.fn(),
}));
vi.mock("@/lib/app-alert", () => ({ Alert: { alert: vi.fn() } }));
vi.mock("@/lib/i18n", async () => {
  const actual = await import("../lib/i18n");
  return {
    ...actual,
    useLanguage: () => ({
      language: runtime.language,
      t: (de: string, en: string, pl?: string) =>
        actual.translate(de, en, runtime.language, pl),
    }),
  };
});
vi.mock("@/lib/glass-preferences", () => ({
  useGlassPreferences: () => ({ reduceMotion: runtime.reduceMotion }),
}));
vi.mock("@/hooks/use-colors", () => ({
  useColors: () => ({
    foreground: "white",
    background: "black",
    border: "gray",
    muted: "muted",
    surface: "surface",
  }),
}));
vi.mock("@/hooks/use-workout-input-editing", () => ({
  useWorkoutInputEditing: () => ({
    editingNumbers: false,
    onInputFocusChange: vi.fn(),
  }),
}));
vi.mock(
  "@/constants/zaymax-design",
  async () => import("../constants/zaymax-design"),
);
vi.mock("@/components/glass-material", () => ({ GlassMaterial: () => null }));
vi.mock("@/components/ui/icon-symbol", () => ({ IconSymbol: () => null }));
vi.mock("@/components/gold-accent", async () => {
  const { View } = await import("react-native");
  return {
    GoldAccent: (props: NativeProps) => (
      <View testID="gold-accent" {...props} />
    ),
  };
});
vi.mock("@/components/screen-container", async () => ({
  ScreenContainer: (await import("react-native")).View,
}));
vi.mock("@/components/motion-pressable", async () => ({
  MotionPressable: (await import("react-native")).Pressable,
}));
vi.mock("@/components/glass-button", async () => ({
  GlassButton: (await import("react-native")).Pressable,
}));
vi.mock("@/components/training-story", () => ({
  TrainingStory: () => null,
  trainingStoryCaptureSize: () => ({ width: 360, height: 640 }),
}));
vi.mock("@/components/workout-rest-timer", () => ({
  WorkoutRestTimer: () => null,
}));
vi.mock("@/components/workout-rest-dock", () => ({
  WorkoutRestDock: () => null,
}));
vi.mock("@/components/training-streak", async () => {
  const { View } = await import("react-native");
  return {
    TrainingStreak: (props: NativeProps) => (
      <View testID="training-streak" {...props} />
    ),
  };
});

function flattenStyle(value: unknown): Record<string, unknown> {
  if (typeof value === "function")
    return flattenStyle(value({ pressed: false }));
  if (Array.isArray(value))
    return Object.assign({}, ...value.map(flattenStyle));
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : {};
}
const workoutTitle =
  "Kraft & Beweglichkeit — langer Trainingsname mit allen Details";
const exerciseName =
  "Bardzo długa nazwa ćwiczenia — wyciskanie na ławce z hantlami";
function render(
  options: {
    summary?: boolean;
    skipped?: boolean;
    checked?: boolean;
    improvements?: number;
    records?: number;
  } = {},
) {
  const exercise = {
    id: "bench",
    name: exerciseName,
    sets: 1,
    reps: 999,
    repsPerSet: [999],
    weightsPerSetKg: [4999.99],
  };
  const workout = { id: "workout", title: workoutTitle, exercises: [exercise] };
  const session = {
    workoutId: "workout",
    startedAt: "2026-09-28T09:00:00Z",
    activeElapsedSeconds: 0,
    skippedExercises: { bench: Boolean(options.skipped) },
    completedSets: { bench: [Boolean(options.checked)] },
    setValues: { bench: [{ reps: 999, weightKg: 4999.99 }] },
    baselineSetValues: { bench: [{ reps: 999, weightKg: 4999.99 }] },
    restSeconds: 90,
    restRemaining: 0,
  };
  runtime.seeds = [
    72,
    DEFAULT_FEEDBACK_SETTINGS,
    workout,
    session,
    null,
    false,
    0,
    3660,
    "kg",
    false,
    false,
    false,
    false,
    false,
    options.summary
      ? {
          workoutTitle,
          exerciseCount: 1,
          skippedExerciseCount: 0,
          durationSeconds: 3660,
          completedSets: 999,
          totalVolumeKg: 149999.7,
          improvementCount: options.improvements ?? 2,
          personalBestCount: options.records ?? 1,
          effort: "gut",
        }
      : null,
    null,
  ];
  runtime.nodes = [];
  runtime.stateIndex = 0;
  runtime.stateChanges = [];
  return renderToStaticMarkup(<ActiveWorkoutScreen />);
}
function byId(testID: string) {
  return runtime.nodes.filter((node) => node.props.testID === testID);
}
function press(testID: string) {
  (byId(testID)[0].props.onPress as () => void)();
}

beforeEach(() => {
  vi.stubGlobal("React", React);
  runtime.width = 320;
  runtime.fontScale = 1.5;
  runtime.language = "de";
  runtime.reduceMotion = true;
  runtime.replace.mockClear();
});
afterEach(() => vi.unstubAllGlobals());

describe("active workout visual hierarchy", () => {
  it.each([false, true])(
    "exposes a checked=%s set to the actual RN Web accessibility mapping",
    (checked) => {
      render({ checked });
      const checkbox = runtime.nodes.find(
        (node) => node.props.accessibilityRole === "checkbox",
      )!;
      const props = createWebDOMProps("div", {
        accessibilityRole: checkbox.props.accessibilityRole,
        accessibilityState: checkbox.props.accessibilityState,
        "aria-checked": checkbox.props["aria-checked"],
      });
      expect(props.role).toBe("checkbox");
      expect(props["aria-checked"]).toBe(checked);
      expect(checkbox.props.accessibilityState).toEqual({ checked });
    },
  );

  it("exposes roles for the set-count and finish/abort actions", () => {
    render();
    const byLabel = (label: string) =>
      runtime.nodes.find((node) => node.props.accessibilityLabel === label)!;
    for (const label of [
      "Satz entfernen",
      "Satz hinzufügen",
      "Training ohne Speichern abbrechen",
    ]) {
      expect(byLabel(label).props.accessibilityRole).toBe("button");
    }
    const finish = runtime.nodes.find(
      (node) =>
        node.kind === "Pressable" &&
        React.Children.toArray(node.props.children).some(
          (child) =>
            React.isValidElement<{ children?: React.ReactNode }>(child) &&
            child.props.children === "Workout beenden",
        ),
    )!;
    expect(finish.props.accessibilityRole).toBe("button");
  });

  it.each(["de", "en", "pl"] as const)(
    "retains readable values and a quiet one-tap skip control at 320px/1.5 in %s",
    (language) => {
      runtime.language = language;
      const html = render();
      expect(html).toContain(exerciseName);
      expect(byId("active-set-surface")[0].style.borderColor).toBe(
        "transparent",
      );
      expect(byId("active-set-fields")[0].style.flexDirection).toBe("column");
      const skip = byId("active-skip-exercise")[0];
      expect(skip.style).toMatchObject({
        minHeight: 44,
        backgroundColor: "transparent",
      });
      expect(skip.style.borderWidth).toBeUndefined();
      expect(skip.props.onPress).toBeTypeOf("function");
      expect(skip.props.accessibilityRole).toBe("button");
      expect(skip.props.accessibilityState).toEqual({ selected: false });
      const inputs = runtime.nodes.filter((node) => node.kind === "TextInput");
      expect(inputs).toHaveLength(2);
      for (const input of inputs) {
        expect(input.style).toMatchObject({
          minHeight: 58,
          fontSize: 24,
          fontVariant: ["tabular-nums"],
        });
        expect(input.style.height).toBeUndefined();
        expect(input.props.onChangeText).toBeTypeOf("function");
        expect(input.props.accessibilityLabel).toBeTruthy();
      }
      expect(inputs[1].props.value).toBe(
        language === "en" ? "4999.99" : "4999,99",
      );
    },
  );
  it("keeps success distinct and the skipped exercise directly reversible", () => {
    render({ checked: true });
    expect(byId("active-set-surface")[0].style.borderColor).toBe(
      ZAYMAX_DESIGN.colors.emeraldLine,
    );
    render({ skipped: true });
    const skip = byId("active-skip-exercise")[0];
    expect(skip.props.accessibilityState).toEqual({ selected: true });
    expect(skip.props.onPress).toBeTypeOf("function");
    expect(skip.style.minHeight).toBe(44);
    expect(skip.style.backgroundColor).toBe(ZAYMAX_DESIGN.colors.surfaceSoft);
  });
});

describe("unified completion results", () => {
  it.each(["de", "en", "pl"] as const)(
    "preserves all five metrics, explanations, effort, streak and actions at 320px/1.5 in %s",
    (language) => {
      runtime.language = language;
      const html = render({ summary: true });
      expect(html).toContain(workoutTitle.replace("&", "&amp;"));
      expect(html).toContain(
        language === "de"
          ? "Gefühl"
          : language === "en"
            ? "Feeling"
            : "Odczucie",
      );
      expect(html).toContain(
        language === "de" ? "Gut" : language === "en" ? "Good" : "Dobrze",
      );
      expect(html).toContain(
        language === "de"
          ? "Sätze verbessert:"
          : language === "en"
            ? "Sets improved:"
            : "Poprawione serie:",
      );
      expect(html).toContain(
        language === "de"
          ? "Neue Übungsrekorde:"
          : language === "en"
            ? "New exercise records:"
            : "Nowe rekordy ćwiczeń:",
      );
      expect(byId("workout-summary-results")).toHaveLength(1);
      const metrics = byId("workout-summary-metric");
      expect(metrics).toHaveLength(5);
      for (const metric of metrics) {
        expect(metric.style).toMatchObject({
          flexBasis: "100%",
          minWidth: 0,
          maxWidth: "100%",
        });
        expect(metric.style.borderWidth).toBeUndefined();
        expect(metric.style.backgroundColor).toBeUndefined();
        expect(metric.style.height).toBeUndefined();
      }
      const primary = byId("workout-summary-primary-value");
      const detail = byId("workout-summary-detail-value");
      expect(primary.map((node) => node.props.children)).toEqual([
        language === "de"
          ? "1 Std. 1 Min."
          : language === "en"
            ? "1 hr 1 min"
            : "1 godz. 1 min",
        "999",
        "149999.7 kg",
      ]);
      expect(detail.map((node) => node.props.children)).toEqual(["2", "1"]);
      expect(
        primary.every(
          (node) =>
            Number(node.style.fontSize) > Number(detail[0].style.fontSize),
        ),
      ).toBe(true);
      for (const node of [
        ...primary,
        ...detail,
        byId("workout-summary-title")[0],
      ]) {
        expect(node.props.numberOfLines).toBeUndefined();
        expect(node.props.allowFontScaling).not.toBe(false);
        expect(node.style.flexShrink).toBe(1);
      }
      expect(byId("training-streak")[0].props.chooseDays).toBe(false);
      for (const id of ["workout-summary-share", "workout-summary-close"]) {
        expect(Number(byId(id)[0].style.minHeight)).toBeGreaterThanOrEqual(44);
        expect(byId(id)[0].style.height).toBeUndefined();
        expect(byId(id)[0].props.onPress).toBeTypeOf("function");
      }
      press("workout-summary-share");
      expect(runtime.stateChanges).toContainEqual({ index: 12, value: true });
      press("workout-summary-close");
      expect(runtime.replace).toHaveBeenCalledWith("/");
    },
  );
  it.each([1, 1.5, 2])(
    "keeps responsive result groups within a 320px viewport at font scale %s",
    (fontScale) => {
      runtime.fontScale = fontScale;
      render({ summary: true });
      const metrics = byId("workout-summary-metric");
      const contentWidth = runtime.width - 44 - 40 - 2 - 28;
      expect(contentWidth).toBeGreaterThan(200);
      if (fontScale > 1.3)
        expect(metrics.every((node) => node.style.flexBasis === "100%")).toBe(
          true,
        );
      else {
        expect(
          ((2 * Number.parseFloat(String(metrics[0].style.flexBasis))) / 100) *
            contentWidth +
            16,
        ).toBeLessThanOrEqual(contentWidth);
        expect(metrics[2].style.flexBasis).toBe("100%");
      }
    },
  );
  it.each([true, false])(
    "respects reduced motion=%s for the existing summary fade",
    (reduceMotion) => {
      runtime.reduceMotion = reduceMotion;
      render({ summary: true });
      const modal = runtime.nodes.find(
        (node) => node.kind === "Modal" && node.props.visible,
      );
      expect(modal?.props.animationType).toBe(reduceMotion ? "none" : "fade");
    },
  );
  it("uses only two small existing achievement accents and none for zero gains", () => {
    render({ summary: true });
    // One pre-existing progress dot plus the two optional summary dots.
    expect(
      byId("gold-accent").filter((node) => node.props.variant === "dot"),
    ).toHaveLength(3);
    render({ summary: true, improvements: 0, records: 0 });
    expect(
      byId("gold-accent").filter((node) => node.props.variant === "dot"),
    ).toHaveLength(1);
    expect(
      byId("workout-summary-detail-value").map((node) => node.props.children),
    ).toEqual(["0", "0"]);
  });
});
