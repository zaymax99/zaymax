vi.mock("@/components/exercise-guide", () => ({ ExerciseGuide: () => null }));
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import ActiveWorkoutScreen from "../app/workout/active/[id]";
import WorkoutEditorScreen from "../app/workout/[id]";
import { runWorkoutDataTask, saveActiveSession } from "../lib/workouts";
import type {
  ActiveSession,
  Workout,
  WorkoutHistoryEntry,
} from "../lib/workouts";

const mocks = vi.hoisted(() => ({
  useState: vi.fn(),
  useRef: vi.fn(),
  useCallback: vi.fn(),
  useEffect: vi.fn(),
  useMemo: vi.fn(),
  alert: vi.fn(),
  warning: vi.fn(),
  success: vi.fn(),
  sound: vi.fn(),
  cancelNotification: vi.fn(),
  syncNotification: vi.fn(),
  flushForeground: vi.fn(),
  captureStory: vi.fn(),
  releaseStory: vi.fn(),
  sharingAvailable: vi.fn(),
  shareStory: vi.fn(),
  appState: { currentState: "active" },
  appStateListeners: new Set<(state: string) => void>(),
  getItem: vi.fn(),
  setItem: vi.fn(),
  removeItem: vi.fn(),
  multiGet: vi.fn(),
  multiSet: vi.fn(),
  multiRemove: vi.fn(),
  router: { replace: vi.fn(), canGoBack: () => false, back: vi.fn() },
  focused: true,
  locale: { language: "de", t: (de: string) => de },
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
vi.mock("react", () => ({
  useState: mocks.useState,
  useRef: mocks.useRef,
  useCallback: mocks.useCallback,
  useEffect: mocks.useEffect,
  useMemo: mocks.useMemo,
}));
vi.mock("@/lib/app-alert", () => ({ Alert: { alert: mocks.alert } }));
vi.mock("react/jsx-runtime", () => ({
  jsx: (type: unknown, props: unknown) => ({ type, props }),
  jsxs: (type: unknown, props: unknown) => ({ type, props }),
  Fragment: "Fragment",
}));
vi.mock("react/jsx-dev-runtime", () => ({
  jsxDEV: (type: unknown, props: unknown) => ({ type, props }),
  Fragment: "Fragment",
}));
vi.mock("react-native", () => ({
  AppState: Object.assign(mocks.appState, {
    addEventListener: (_event: string, listener: (state: string) => void) => {
      mocks.appStateListeners.add(listener);
      return { remove: () => mocks.appStateListeners.delete(listener) };
    },
  }),
  useWindowDimensions: () => ({
    width: 393,
    height: 852,
    fontScale: 1,
    scale: 3,
  }),
  Alert: { alert: mocks.alert },
  Modal: "Modal",
  KeyboardAvoidingView: "KeyboardAvoidingView",
  PixelRatio: { get: () => 2 },
  Platform: { OS: "ios" },
  Pressable: "Pressable",
  ScrollView: "ScrollView",
  Text: "Text",
  TextInput: "TextInput",
  View: "View",
  StyleSheet: {
    hairlineWidth: 0.5,
    absoluteFill: {},
    create: (value: unknown) => value,
  },
}));
vi.mock("expo-router", () => ({
  useFocusEffect: (callback: () => unknown) =>
    mocks.useEffect(
      () => (mocks.focused ? callback() : undefined),
      [callback, mocks.focused],
    ),
  useLocalSearchParams: () => ({ id: "push" }),
  useRouter: () => mocks.router,
}));
vi.mock("react-native-reanimated", () => {
  const transition = { duration: () => transition, delay: () => transition };
  return {
    default: { View: "AnimatedView" },
    FadeInDown: transition,
    FadeIn: transition,
    Layout: transition,
    useSharedValue: (value: unknown) => mocks.useRef({ value }).current,
    useAnimatedStyle: (callback: () => unknown) => callback(),
    withDelay: (_delay: unknown, value: unknown) => value,
    withSequence: (...values: unknown[]) => values.at(-1),
    withTiming: (value: unknown) => value,
  };
});
vi.mock("expo-sharing", () => ({
  isAvailableAsync: mocks.sharingAvailable,
  shareAsync: mocks.shareStory,
}));
vi.mock("react-native-view-shot", () => ({
  captureRef: mocks.captureStory,
  releaseCapture: mocks.releaseStory,
}));
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 34, left: 0, right: 0 }),
}));
vi.mock("@/components/glass-material", () => ({
  GlassMaterial: "GlassMaterial",
}));
vi.mock("@/components/scroll-edge-fade", () => ({
  ScrollEdgeFade: () => null,
}));
vi.mock("@/components/liquid-glass-surface", () => ({
  LiquidGlassSurface: "LiquidGlassSurface",
}));
vi.mock("@/components/glass-button", () => ({ GlassButton: "GlassButton" }));
vi.mock("@/components/motion-pressable", () => ({
  MotionPressable: "MotionPressable",
}));
vi.mock("@/components/gold-accent", () => ({ GoldAccent: "GoldAccent" }));
vi.mock("@/components/screen-container", () => ({
  ScreenContainer: "ScreenContainer",
}));
vi.mock("@/components/training-story", () => ({
  TrainingStory: "TrainingStory",
  trainingStoryCaptureSize: (_platform: string, ratio: number) => ({
    width: 1080 / ratio,
    height: 1920 / ratio,
  }),
}));
vi.mock("@/components/workout-rest-timer", () => ({
  WorkoutRestTimer: "WorkoutRestTimer",
}));
vi.mock("@/components/workout-rest-dock", () => ({
  WorkoutRestDock: "WorkoutRestDock",
}));
vi.mock("@/components/training-streak", () => ({
  TrainingStreak: "TrainingStreak",
}));
vi.mock(
  "@/lib/feedback-settings",
  async () => import("../lib/feedback-settings"),
);
vi.mock(
  "@/lib/workout-feedback",
  async () => import("../lib/workout-feedback"),
);
vi.mock(
  "@/lib/settings-updates",
  async () => import("../lib/settings-updates"),
);
vi.mock("@/lib/app-sounds", () => ({ playAppSound: mocks.sound }));
vi.mock("@/lib/rest-timer-notifications", () => ({
  cancelRestTimerNotification: mocks.cancelNotification,
  syncRestTimerNotification: mocks.syncNotification,
}));
vi.mock("@/lib/rest-timer-feedback", () => ({
  flushForegroundRestFeedback: mocks.flushForeground,
}));
vi.mock("@/components/ui/icon-symbol", () => ({ IconSymbol: "IconSymbol" }));
vi.mock(
  "@/constants/zaymax-design",
  async () => import("../constants/zaymax-design"),
);
vi.mock("@/lib/workouts", async () => import("../lib/workouts"));
vi.mock(
  "@/lib/workout-duration",
  async () => import("../lib/workout-duration"),
);
vi.mock("@/lib/workout-history", async () => import("../lib/workout-history"));
vi.mock("@/lib/workout-editor", async () => import("../lib/workout-editor"));
vi.mock(
  "@/lib/serial-task-queue",
  async () => import("../lib/serial-task-queue"),
);
vi.mock("@/hooks/use-colors", () => ({
  useColors: () => ({
    foreground: "white",
    background: "black",
    muted: "gray",
    surface: "gray",
    border: "gray",
  }),
}));
vi.mock("@/hooks/use-workout-input-editing", () => ({
  useWorkoutInputEditing: () => ({
    editingNumbers: false,
    onInputFocusChange: () => undefined,
  }),
}));
vi.mock("@/lib/haptics", () => ({
  hapticAction: vi.fn(),
  hapticSelection: vi.fn(),
  hapticSuccess: mocks.success,
  hapticTap: vi.fn(),
  hapticWarning: mocks.warning,
}));
vi.mock("@/lib/i18n", () => ({
  useLanguage: () => mocks.locale,
  usesDecimalComma: () => true,
}));
vi.mock("@/lib/glass-preferences", () => ({
  useGlassPreferences: () => ({ reduceMotion: true }),
}));
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: mocks.getItem,
    setItem: mocks.setItem,
    removeItem: mocks.removeItem,
    multiGet: mocks.multiGet,
    multiSet: mocks.multiSet,
    multiRemove: mocks.multiRemove,
  },
}));

type Node = {
  type: unknown;
  props: { children?: unknown; onPress?: () => void; [key: string]: unknown };
};
type Slot = {
  value: unknown;
  dependencies?: readonly unknown[];
  cleanup?: () => void;
  setter?: (value: unknown) => void;
};
const equalDeps = (left?: readonly unknown[], right?: readonly unknown[]) =>
  !!left &&
  !!right &&
  left.length === right.length &&
  left.every((value, index) => Object.is(value, right[index]));
const hosts: ScreenHost[] = [];

class ScreenHost {
  private slots: Slot[] = [];
  private cursor = 0;
  private effects: (() => void)[] = [];
  tree: unknown;

  constructor(private component: () => unknown = ActiveWorkoutScreen) {
    hosts.push(this);
    this.bindHooks();
  }

  private bindHooks() {
    mocks.useState.mockImplementation((initial: unknown) => {
      const index = this.cursor++;
      if (!this.slots[index]) {
        const slot: Slot = {
          value: typeof initial === "function" ? initial() : initial,
        };
        slot.setter = (value) => {
          slot.value = typeof value === "function" ? value(slot.value) : value;
        };
        this.slots[index] = slot;
      }
      return [this.slots[index].value, this.slots[index].setter];
    });
    mocks.useRef.mockImplementation((initial: unknown) => {
      const index = this.cursor++;
      this.slots[index] ??= { value: { current: initial } };
      return this.slots[index].value;
    });
    mocks.useCallback.mockImplementation(
      (callback: unknown, dependencies: readonly unknown[]) => {
        const index = this.cursor++;
        if (!equalDeps(this.slots[index]?.dependencies, dependencies))
          this.slots[index] = { value: callback, dependencies };
        return this.slots[index].value;
      },
    );
    mocks.useMemo.mockImplementation(
      (callback: () => unknown, dependencies: readonly unknown[]) => {
        const index = this.cursor++;
        if (!equalDeps(this.slots[index]?.dependencies, dependencies))
          this.slots[index] = { value: callback(), dependencies };
        return this.slots[index].value;
      },
    );
    mocks.useEffect.mockImplementation(
      (effect: () => (() => void) | void, dependencies: readonly unknown[]) => {
        const index = this.cursor++;
        const previous = this.slots[index];
        if (equalDeps(previous?.dependencies, dependencies)) return;
        const slot: Slot = { value: undefined, dependencies };
        this.slots[index] = slot;
        this.effects.push(() => {
          previous?.cleanup?.();
          slot.cleanup = effect() || undefined;
        });
      },
    );
  }

  render() {
    this.bindHooks();
    this.cursor = 0;
    this.tree = this.component();
    for (const effect of this.effects.splice(0)) effect();
  }

  async settle() {
    for (let pass = 0; pass < 12; pass += 1) {
      this.render();
      for (let index = 0; index < 12; index += 1) await Promise.resolve();
    }
  }

  unmount() {
    for (const slot of this.slots) slot.cleanup?.();
  }
}

function nodes(value: unknown): Node[] {
  if (Array.isArray(value)) return value.flatMap(nodes);
  if (!value || typeof value !== "object" || !("props" in value)) return [];
  const node = value as Node;
  return [node, ...nodes(node.props.children)];
}
function textOf(value: unknown): string {
  if (Array.isArray(value)) return value.map(textOf).filter(Boolean).join(" ");
  if (typeof value === "string" || typeof value === "number")
    return String(value);
  if (!value || typeof value !== "object" || !("props" in value)) return "";
  return textOf((value as Node).props.children);
}
function button(host: ScreenHost, text: string) {
  const node = nodes(host.tree).find(
    (item) => item.props.onPress && textOf(item) === text,
  );
  if (!node?.props.onPress) throw new Error(`Missing button: ${text}`);
  return node.props.onPress;
}

function restTimer(host: ScreenHost) {
  const timer = nodes(host.tree).find(
    (node) => node.type === "WorkoutRestTimer",
  );
  if (!timer) throw new Error("Missing rest timer");
  return timer.props as {
    time: string;
    running: boolean;
    disabled: boolean;
    extendDisabled: boolean;
    onExtend: () => void;
    onReset: () => void;
    onToggle: () => void;
  };
}

const now = new Date("2026-09-11T18:00:00.000Z");
const workout: Workout = {
  id: "push",
  title: "Push",
  createdAt: now.toISOString(),
  updatedAt: now.toISOString(),
  exercises: [
    {
      id: "bench",
      name: "Brustpresse",
      sets: 1,
      reps: 10,
      repsPerSet: [10],
      weightKg: 50,
      weightsPerSetKg: [50],
    },
  ],
};
const session: ActiveSession = {
  workoutId: "push",
  startedAt: new Date(now.getTime() - 30 * 60_000).toISOString(),
  activeElapsedSeconds: 0,
  skippedExercises: {},
  setValues: { bench: [{ reps: 12, weightKg: 55 }] },
  baselineSetValues: { bench: [{ reps: 10, weightKg: 50 }] },
  completedSets: { bench: [true] },
  restSeconds: 90,
  restRemaining: 0,
};
let storage: Map<string, string>;
const readHistory = () =>
  JSON.parse(
    storage.get("zaymax.workout-history.v1") ?? "[]",
  ) as WorkoutHistoryEntry[];

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("React", {
    Fragment: "Fragment",
    createElement: (
      type: unknown,
      props: Record<string, unknown> | null,
      ...children: unknown[]
    ) => ({ type, props: { ...props, children } }),
  });
  vi.useFakeTimers();
  vi.setSystemTime(now);
  mocks.appState.currentState = "active";
  mocks.focused = true;
  mocks.appStateListeners.clear();
  mocks.locale.t = (de: string) => de;
  storage = new Map([
    ["zaymax.workouts.builder.v1", JSON.stringify([workout])],
    ["zaymax.active-session.v1", JSON.stringify(session)],
  ]);
  mocks.getItem.mockImplementation(
    async (key: string) => storage.get(key) ?? null,
  );
  mocks.setItem.mockImplementation(async (key: string, value: string) => {
    storage.set(key, value);
  });
  mocks.removeItem.mockImplementation(async (key: string) => {
    storage.delete(key);
  });
  mocks.multiGet.mockImplementation(async (keys: string[]) =>
    keys.map((key) => [key, storage.get(key) ?? null]),
  );
  mocks.multiSet.mockImplementation(async (entries: [string, string][]) => {
    for (const [key, value] of entries) storage.set(key, value);
  });
  mocks.multiRemove.mockImplementation(async (keys: string[]) => {
    for (const key of keys) storage.delete(key);
  });
});
afterEach(async () => {
  for (const host of hosts.splice(0)) host.unmount();
  await runWorkoutDataTask(async () => undefined);
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("active workout asynchronous safety", () => {
  it.each(["blur", "unmount"])(
    "does not show a late autosave warning after %s or consume a later visible warning",
    async (exit) => {
      const host = new ScreenHost();
      await host.settle();
      const repsField = () =>
        nodes(host.tree).find(
          (node) =>
            typeof node.type === "function" &&
            node.type.name === "NumberField" &&
            node.props.integer,
        )!;
      let release!: () => void;
      const pending = new Promise<void>((resolve) => {
        release = resolve;
      });
      mocks.setItem.mockImplementationOnce(async () => {
        await pending;
        throw new Error("storage unavailable");
      });
      (repsField().props.onChange as (value: number) => void)(17);
      host.render();
      if (exit === "unmount") host.unmount();
      else {
        mocks.focused = false;
        host.render();
      }
      release();
      await runWorkoutDataTask(async () => undefined);
      expect(mocks.alert).not.toHaveBeenCalled();
      if (exit === "blur") {
        mocks.focused = true;
        await host.settle();
        mocks.setItem.mockRejectedValueOnce(
          new Error("storage still unavailable"),
        );
        (repsField().props.onChange as (value: number) => void)(18);
        await host.settle();
        expect(mocks.alert).toHaveBeenCalledWith(
          "Training konnte nicht zwischengespeichert werden",
          expect.any(String),
        );
      }
    },
  );

  it.each(["check", "skip"])(
    "uses a rapid %s before Finish without a stale incomplete-workout warning",
    async (action) => {
      storage.set(
        "zaymax.active-session.v1",
        JSON.stringify({ ...session, completedSets: { bench: [false] } }),
      );
      const host = new ScreenHost();
      await host.settle();
      if (action === "check")
        nodes(host.tree).find(
          (node) => node.props.accessibilityRole === "checkbox",
        )!.props.onPress!();
      else
        nodes(host.tree).find(
          (node) => node.props.testID === "active-skip-exercise",
        )!.props.onPress!();
      button(host, "Workout beenden")();
      expect(mocks.alert).not.toHaveBeenCalled();
      host.render();
      expect(
        nodes(host.tree).filter(
          (node) => node.type === "Modal" && node.props.visible,
        ),
      ).toHaveLength(1);
    },
  );

  it("keeps editor inputs and retry available after a failed save", async () => {
    storage.delete("zaymax.active-session.v1");
    const host = new ScreenHost(WorkoutEditorScreen);
    await host.settle();
    mocks.setItem.mockRejectedValueOnce(new Error("storage unavailable"));
    button(host, "Workout speichern")();
    await host.settle();
    const name = nodes(host.tree).find((node) => node.type === "TextInput")!;
    expect(name.props.editable).toBe(true);
    expect(name.props.value).toBe(workout.title);
    expect(mocks.alert).toHaveBeenCalled();
    (name.props.onChangeText as (value: string) => void)("After retry");
    button(host, "Workout speichern")();
    await host.settle();
    expect(
      JSON.parse(storage.get("zaymax.workouts.builder.v1")!)[0].title,
    ).toBe("After retry");
    expect(mocks.router.replace).toHaveBeenCalledWith("/");
  });

  it.each([
    ["unmount", false],
    ["unmount", true],
    ["blur", false],
    ["blur", true],
  ] as const)(
    "does not navigate or alert after a pending abort settles following %s (failure=%s)",
    async (exit, fails) => {
      const host = new ScreenHost();
      await host.settle();
      let release!: () => void;
      const pending = new Promise<void>((resolve) => {
        release = resolve;
      });
      mocks.removeItem.mockImplementationOnce(async (key: string) => {
        await pending;
        if (fails) throw new Error("storage unavailable");
        storage.delete(key);
      });
      button(host, "Training abbrechen")();
      const choices = mocks.alert.mock.lastCall?.[2] as {
        style?: string;
        onPress?: () => void;
      }[];
      choices.find((choice) => choice.style === "destructive")!.onPress!();
      mocks.alert.mockClear();
      mocks.success.mockClear();
      if (exit === "unmount") host.unmount();
      else {
        mocks.focused = false;
        host.render();
      }
      release();
      for (let pass = 0; pass < 120; pass += 1) await Promise.resolve();
      expect(mocks.router.replace).not.toHaveBeenCalled();
      expect(mocks.alert).not.toHaveBeenCalled();
      expect(mocks.success).not.toHaveBeenCalled();
      expect(storage.has("zaymax.active-session.v1")).toBe(fails);
    },
  );

  it("locks editor draft controls during a save so later typing cannot be silently discarded", async () => {
    storage.delete("zaymax.active-session.v1");
    const host = new ScreenHost(WorkoutEditorScreen);
    await host.settle();
    const nameInput = nodes(host.tree).find(
      (node) => node.type === "TextInput",
    )!;
    const card = nodes(host.tree).find(
      (node) =>
        typeof node.type === "function" && node.type.name === "ExerciseCard",
    )!;
    let release!: () => void;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    mocks.setItem.mockImplementationOnce(async (key: string, value: string) => {
      await pending;
      storage.set(key, value);
    });
    button(host, "Workout speichern")();
    // Ignore late native events even before disabled props have committed.
    (nameInput.props.onChangeText as (value: string) => void)(
      "Unsaved late name",
    );
    (card.props.onChange as (patch: unknown) => void)({
      name: "Unsaved late exercise",
    });
    host.render();
    const pendingName = nodes(host.tree).find(
      (node) => node.type === "TextInput",
    )!;
    const pendingCard = nodes(host.tree).find(
      (node) =>
        typeof node.type === "function" && node.type.name === "ExerciseCard",
    )!;
    release();
    await host.settle();
    expect(pendingName.props.value).toBe(workout.title);
    expect(pendingName.props.editable).toBe(false);
    expect(pendingCard.props.disabled).toBe(true);
    const saved = JSON.parse(
      storage.get("zaymax.workouts.builder.v1")!,
    )[0] as Workout;
    expect(saved.title).toBe(workout.title);
    expect(saved.exercises[0].name).toBe(workout.exercises[0].name);
  });

  it("does not re-save an unchanged older screen over a newer screen on unmount", async () => {
    const older = new ScreenHost();
    await older.settle();
    const newer = new ScreenHost();
    await newer.settle();
    const reps = nodes(newer.tree).find(
      (node) =>
        typeof node.type === "function" &&
        node.type.name === "NumberField" &&
        node.props.integer,
    )!;
    (reps.props.onChange as (value: number) => void)(17);
    await newer.settle();
    older.unmount();
    await runWorkoutDataTask(async () => undefined);
    expect(
      JSON.parse(storage.get("zaymax.active-session.v1")!).setValues.bench[0]
        .reps,
    ).toBe(17);
  });

  it("does not flush an unrendered input over replacement data during unmount", async () => {
    const host = new ScreenHost();
    await host.settle();
    const reps = nodes(host.tree).find(
      (node) =>
        typeof node.type === "function" &&
        node.type.name === "NumberField" &&
        node.props.integer,
    )!;
    (reps.props.onChange as (value: number) => void)(17);
    await runWorkoutDataTask(
      async () => {
        storage.set("zaymax.active-session.v1", "replacement");
      },
      { replaceData: true },
    );
    host.unmount();
    await runWorkoutDataTask(async () => undefined);
    expect(storage.get("zaymax.active-session.v1")).toBe("replacement");
  });

  it("retains a last numeric edit when unmount happens before its persistence render", async () => {
    const host = new ScreenHost();
    await host.settle();
    const reps = nodes(host.tree).find(
      (node) =>
        typeof node.type === "function" &&
        node.type.name === "NumberField" &&
        node.props.integer,
    )!;
    (reps.props.onChange as (value: number) => void)(17);
    host.unmount();
    for (let pass = 0; pass < 60; pass += 1) await Promise.resolve();
    expect(
      JSON.parse(storage.get("zaymax.active-session.v1")!).setValues.bench[0]
        .reps,
    ).toBe(17);
  });

  it.each([
    { skipped: true, reps: 100, weightKg: 1000 },
    { skipped: false, reps: 0, weightKg: 1000 },
  ])(
    "ignores unperformed legacy sets for personal records: %j",
    async (legacy) => {
      storage.set(
        "zaymax.workout-history.v1",
        JSON.stringify([
          {
            id: "unperformed",
            workoutId: workout.id,
            workoutTitle: workout.title,
            completedAt: "2026-09-10T18:00:00Z",
            exercises: [
              {
                exerciseId: "bench",
                name: "Brustpresse",
                skipped: legacy.skipped,
                sets: [
                  {
                    setNumber: 1,
                    reps: legacy.reps,
                    weightKg: legacy.weightKg,
                  },
                ],
              },
            ],
          },
          {
            id: "performed",
            workoutId: workout.id,
            workoutTitle: workout.title,
            completedAt: "2026-09-09T18:00:00Z",
            exercises: [
              {
                exerciseId: "bench",
                name: "Brustpresse",
                sets: [{ setNumber: 1, reps: 10, weightKg: 50 }],
              },
            ],
          },
        ]),
      );
      const host = new ScreenHost();
      await host.settle();
      button(host, "Gut Genau richtig")();
      await host.settle();
      const completed = readHistory().find(
        (entry) => entry.startedAt === session.startedAt,
      )!;
      expect(completed.personalBestCount).toBe(2);
      expect(completed.exercises[0].sets[0]).toMatchObject({
        repsPersonalBest: true,
        weightPersonalBest: true,
      });
    },
  );

  it("checks the latest set selection when Finish follows an uncheck before rerender", async () => {
    const host = new ScreenHost();
    await host.settle();
    const checkbox = nodes(host.tree).find(
      (node) => node.props.accessibilityRole === "checkbox",
    )!;
    checkbox.props.onPress!();
    button(host, "Workout beenden")();
    expect(mocks.alert).toHaveBeenCalledWith(
      "Workout noch nicht fertig",
      expect.stringContaining("1 Satz"),
      expect.any(Array),
    );
  });

  it.each([
    ["unmount", false],
    ["unmount", true],
    ["blur", false],
    ["blur", true],
  ] as const)(
    "does not redirect or alert after an editor save settles following %s (failure=%s)",
    async (exit, fails) => {
      storage.delete("zaymax.active-session.v1");
      const host = new ScreenHost(WorkoutEditorScreen);
      await host.settle();
      let release!: () => void;
      const pending = new Promise<void>((resolve) => {
        release = resolve;
      });
      mocks.setItem.mockImplementationOnce(
        async (key: string, value: string) => {
          await pending;
          if (fails) throw new Error("storage unavailable");
          storage.set(key, value);
        },
      );
      button(host, "Workout speichern")();
      if (exit === "unmount") host.unmount();
      else {
        mocks.focused = false;
        host.render();
      }
      release();
      for (let pass = 0; pass < 80; pass += 1) await Promise.resolve();
      expect(mocks.router.replace).not.toHaveBeenCalled();
      expect(mocks.alert).not.toHaveBeenCalled();
      expect(mocks.success).not.toHaveBeenCalled();
      if (!fails) expect(storage.has("zaymax.workouts.builder.v1")).toBe(true);
      if (exit === "blur") {
        mocks.focused = true;
        await host.settle();
        const save = nodes(host.tree).find(
          (node) => node.props.onPress && textOf(node) === "Workout speichern",
        );
        expect(save?.props.disabled).toBe(false);
      }
    },
  );

  it("keeps the existing rest reminder while a resumed workout is still loading", async () => {
    const restEndsAt = new Date(now.getTime() + 90_000).toISOString();
    storage.set(
      "zaymax.active-session.v1",
      JSON.stringify({ ...session, restRemaining: 90, restEndsAt }),
    );
    const previous = new ScreenHost();
    await previous.settle();
    previous.unmount();
    mocks.cancelNotification.mockClear();
    mocks.syncNotification.mockClear();

    let release!: () => void;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    mocks.getItem.mockImplementationOnce(async (key: string) => {
      await pending;
      return storage.get(key) ?? null;
    });
    const resumed = new ScreenHost();
    await resumed.settle();
    const loadingText = textOf(resumed.tree);
    const cancellationsWhileLoading =
      mocks.cancelNotification.mock.calls.length;
    release();
    await resumed.settle();

    expect(loadingText).toContain("Training wird geladen");
    expect(cancellationsWhileLoading).toBe(0);
    expect(mocks.cancelNotification).not.toHaveBeenCalled();
    expect(mocks.syncNotification).toHaveBeenCalledWith(
      expect.objectContaining({ endsAt: restEndsAt }),
    );
    expect(restTimer(resumed).running).toBe(true);
  });

  it("keeps the existing rest reminder when loading the resumed workout fails", async () => {
    const restEndsAt = new Date(now.getTime() + 90_000).toISOString();
    storage.set(
      "zaymax.active-session.v1",
      JSON.stringify({ ...session, restRemaining: 90, restEndsAt }),
    );
    const previous = new ScreenHost();
    await previous.settle();
    previous.unmount();
    mocks.cancelNotification.mockClear();
    mocks.syncNotification.mockClear();

    mocks.getItem.mockRejectedValueOnce(new Error("read-unavailable"));
    const resumed = new ScreenHost();
    await resumed.settle();

    expect(textOf(resumed.tree)).toContain(
      "Training konnte nicht geladen werden",
    );
    expect(mocks.cancelNotification).not.toHaveBeenCalled();
    expect(mocks.syncNotification).not.toHaveBeenCalled();
    expect(
      (JSON.parse(storage.get("zaymax.active-session.v1")!) as ActiveSession)
        .restEndsAt,
    ).toBe(restEndsAt);
  });

  it("does not record the same session twice through two mounted workout screens", async () => {
    const first = new ScreenHost();
    await first.settle();
    const second = new ScreenHost();
    await second.settle();

    button(second, "Gut Genau richtig")();
    await second.settle();
    expect(readHistory()).toHaveLength(1);
    expect(storage.has("zaymax.active-session.v1")).toBe(false);

    button(first, "Gut Genau richtig")();
    await first.settle();
    expect(readHistory()).toHaveLength(1);
    expect(storage.has("zaymax.active-session.v1")).toBe(false);
  });

  it("does not let the hidden screen's timer resurrect a completed session", async () => {
    storage.set(
      "zaymax.active-session.v1",
      JSON.stringify({
        ...session,
        restRemaining: 2,
        restEndsAt: new Date(now.getTime() + 2000).toISOString(),
      }),
    );
    const first = new ScreenHost();
    await first.settle();
    const second = new ScreenHost();
    await second.settle();
    button(second, "Gut Genau richtig")();
    await second.settle();
    expect(storage.has("zaymax.active-session.v1")).toBe(false);

    await vi.advanceTimersByTimeAsync(2000);
    await first.settle();
    expect(storage.has("zaymax.active-session.v1")).toBe(false);
    expect(readHistory()).toHaveLength(1);
  });

  it("does not let an older workout screen cancel a newer session", async () => {
    const host = new ScreenHost();
    await host.settle();
    const replacement = {
      ...session,
      startedAt: new Date(now.getTime() + 1000).toISOString(),
    };
    storage.set("zaymax.active-session.v1", JSON.stringify(replacement));
    button(host, "Training abbrechen")();
    const choices = mocks.alert.mock.lastCall?.[2] as {
      style?: string;
      onPress?: () => void;
    }[];
    choices.find((choice) => choice.style === "destructive")?.onPress?.();
    await host.settle();
    expect(JSON.parse(storage.get("zaymax.active-session.v1")!)).toEqual(
      replacement,
    );
    expect(readHistory()).toHaveLength(0);
  });

  it("opens only one native Story share sheet after two rapid taps and permits retry after failure", async () => {
    const host = new ScreenHost();
    await host.settle();
    button(host, "Gut Genau richtig")();
    await host.settle();
    nodes(host.tree).find(
      (node) => node.props.accessibilityLabel === "Training als Story teilen",
    )!.props.onPress!();
    await host.settle();
    const story = nodes(host.tree).find(
      (node) => node.type === "TrainingStory",
    )!;
    (story.props.ref as { current: unknown }).current = { nativeView: true };
    mocks.sharingAvailable.mockResolvedValue(true);
    let release!: () => void;
    mocks.captureStory.mockImplementationOnce(
      () =>
        new Promise<string>((resolve) => {
          release = () => resolve("file://test-story.png");
        }),
    );
    const share = nodes(host.tree).find(
      (node) => node.props.accessibilityLabel === "Story jetzt teilen",
    )!.props.onPress!;
    share();
    share();
    await host.settle();
    expect(mocks.captureStory).toHaveBeenCalledTimes(1);
    expect(mocks.captureStory.mock.lastCall?.[1]).toMatchObject({
      width: 540,
      height: 960,
      result: "tmpfile",
    });
    release();
    await host.settle();
    expect(mocks.shareStory).toHaveBeenCalledTimes(1);
    expect(mocks.releaseStory).toHaveBeenCalledWith("file://test-story.png");
    mocks.captureStory.mockRejectedValueOnce(new Error("capture-failed"));
    share();
    await host.settle();
    expect(mocks.alert).toHaveBeenCalled();
    expect(mocks.releaseStory).toHaveBeenCalledTimes(1);
    mocks.captureStory.mockResolvedValueOnce("file://retry-story.png");
    share();
    await host.settle();
    expect(mocks.shareStory).toHaveBeenCalledTimes(2);
    expect(mocks.releaseStory).toHaveBeenLastCalledWith(
      "file://retry-story.png",
    );
  });

  it.each([false, true])(
    "releases only its temporary Story after sharing settles (failure: %s)",
    async (fails) => {
      const host = new ScreenHost();
      await host.settle();
      button(host, "Gut Genau richtig")();
      await host.settle();
      const savedHistory = storage.get("zaymax.workout-history.v1");
      nodes(host.tree).find(
        (node) => node.props.accessibilityLabel === "Training als Story teilen",
      )!.props.onPress!();
      await host.settle();
      const story = nodes(host.tree).find(
        (node) => node.type === "TrainingStory",
      )!;
      (story.props.ref as { current: unknown }).current = { nativeView: true };
      mocks.sharingAvailable.mockResolvedValue(true);
      mocks.captureStory.mockResolvedValue("file://temporary-story.png");
      let finishShare!: () => void;
      mocks.shareStory.mockImplementationOnce(
        () =>
          new Promise<void>((resolve, reject) => {
            finishShare = () =>
              fails ? reject(new Error("share-failed")) : resolve();
          }),
      );
      nodes(host.tree).find(
        (node) => node.props.accessibilityLabel === "Story jetzt teilen",
      )!.props.onPress!();
      await host.settle();
      expect(mocks.releaseStory).not.toHaveBeenCalled();
      finishShare();
      await host.settle();
      expect(mocks.releaseStory).toHaveBeenCalledOnce();
      expect(mocks.releaseStory).toHaveBeenCalledWith(
        "file://temporary-story.png",
      );
      expect(storage.get("zaymax.workout-history.v1")).toBe(savedHistory);
      const sharingButton = nodes(host.tree).find(
        (node) => node.props.accessibilityLabel === "Story jetzt teilen",
      )!;
      expect(sharingButton.props.disabled).toBe(false);
    },
  );

  it("saves the latest editor name and set-count draft even before the next render", async () => {
    storage.delete("zaymax.active-session.v1");
    const host = new ScreenHost(WorkoutEditorScreen);
    await host.settle();
    const card = nodes(host.tree).find(
      (node) =>
        typeof node.type === "function" && node.type.name === "ExerciseCard",
    )!;
    (card.props.onChange as (patch: unknown) => void)({ name: "Latest press" });
    (card.props.onSetCountTextChange as (value: string) => void)("4");
    const nameInput = nodes(host.tree).find(
      (node) => node.type === "TextInput",
    )!;
    (nameInput.props.onChangeText as (value: string) => void)("Latest workout");
    button(host, "Workout speichern")();
    await host.settle();
    const saved = JSON.parse(
      storage.get("zaymax.workouts.builder.v1")!,
    )[0] as Workout;
    expect(saved.title).toBe("Latest workout");
    expect(saved.exercises[0].name).toBe("Latest press");
    expect(saved.exercises[0].sets).toBe(4);
  });

  it("keeps edits to different editor set rows when native changes arrive before rerender", async () => {
    storage.delete("zaymax.active-session.v1");
    storage.set(
      "zaymax.workouts.builder.v1",
      JSON.stringify([
        {
          ...workout,
          exercises: [
            {
              ...workout.exercises[0],
              sets: 2,
              repsPerSet: [10, 10],
              weightsPerSetKg: [50, 50],
            },
          ],
        },
      ]),
    );
    const host = new ScreenHost(WorkoutEditorScreen);
    await host.settle();
    const card = nodes(host.tree).find(
      (node) =>
        typeof node.type === "function" && node.type.name === "ExerciseCard",
    )!;
    const cardTree = (card.type as (props: unknown) => unknown)(card.props);
    const rows = nodes(cardTree).filter(
      (node) =>
        typeof node.type === "function" && node.type.name === "SetDetailRow",
    );
    (rows[0].props.onRepsChange as (value: number) => void)(11);
    (rows[1].props.onRepsChange as (value: number) => void)(12);
    (rows[0].props.onWeightChange as (value: number) => void)(20.25);
    (rows[1].props.onWeightChange as (value: number) => void)(30.15);
    button(host, "Workout speichern")();
    await host.settle();
    const saved = JSON.parse(
      storage.get("zaymax.workouts.builder.v1")!,
    )[0] as Workout;
    expect(saved.exercises[0].repsPerSet).toEqual([11, 12]);
    expect(saved.exercises[0].weightsPerSetKg).toEqual([20.25, 30.15]);
  });

  it("commits a rapid set-count blur without discarding same-event editor changes", async () => {
    storage.delete("zaymax.active-session.v1");
    const host = new ScreenHost(WorkoutEditorScreen);
    await host.settle();
    const card = nodes(host.tree).find(
      (node) =>
        typeof node.type === "function" && node.type.name === "ExerciseCard",
    )!;
    (card.props.onSetCountTextChange as (value: string) => void)("4");
    (card.props.onSetCountCommit as () => void)();
    (card.props.onChange as (patch: unknown) => void)({ name: "Latest press" });
    button(host, "Workout speichern")();
    await host.settle();
    const saved = JSON.parse(
      storage.get("zaymax.workouts.builder.v1")!,
    )[0] as Workout;
    expect(saved.exercises[0].sets).toBe(4);
    expect(saved.exercises[0].name).toBe("Latest press");
  });

  it("extends the precise running deadline immediately without changing the default", async () => {
    const originalEnd = now.getTime() + 90_250;
    storage.set(
      "zaymax.settings.v1",
      JSON.stringify({ restSeconds: 90, weightUnit: "kg" }),
    );
    const settingsBefore = storage.get("zaymax.settings.v1");
    storage.set(
      "zaymax.active-session.v1",
      JSON.stringify({
        ...session,
        restRemaining: 91,
        restEndsAt: new Date(originalEnd).toISOString(),
      }),
    );
    const host = new ScreenHost();
    await host.settle();
    vi.advanceTimersByTime(10_050);
    const extend = restTimer(host).onExtend;
    mocks.syncNotification.mockClear();
    extend();
    // The old foreground/OS alarm is replaced before a React effect runs.
    expect(mocks.syncNotification.mock.lastCall?.[0].endsAt).toBe(
      new Date(originalEnd + 30_000).toISOString(),
    );
    extend();
    expect(mocks.syncNotification.mock.lastCall?.[0].endsAt).toBe(
      new Date(originalEnd + 60_000).toISOString(),
    );
    await host.settle();
    const saved = JSON.parse(
      storage.get("zaymax.active-session.v1")!,
    ) as ActiveSession;
    expect(saved.restRemaining).toBe(141);
    expect(saved.restSeconds).toBe(90);
    expect(restTimer(host).running).toBe(true);
    expect(storage.get("zaymax.settings.v1")).toBe(settingsBefore);
  });

  it("adds to paused time without starting it, and a rapid Play uses the new amount", async () => {
    storage.set(
      "zaymax.active-session.v1",
      JSON.stringify({ ...session, restRemaining: 45 }),
    );
    const host = new ScreenHost();
    await host.settle();
    const controls = restTimer(host);
    mocks.syncNotification.mockClear();
    controls.onExtend();
    await host.settle();
    expect(restTimer(host).time).toBe("01:15");
    expect(restTimer(host).running).toBe(false);
    expect(mocks.syncNotification).not.toHaveBeenCalled();
    // Even these two callbacks from an old render must use current session data.
    controls.onExtend();
    controls.onToggle();
    expect(mocks.syncNotification.mock.lastCall?.[0].endsAt).toBe(
      new Date(now.getTime() + 105_000).toISOString(),
    );
    await host.settle();
    expect(restTimer(host).time).toBe("01:45");
    expect(restTimer(host).running).toBe(true);
  });

  it("prepares 30 seconds from zero without starting a new pause", async () => {
    const host = new ScreenHost();
    await host.settle();
    restTimer(host).onExtend();
    await host.settle();
    expect(restTimer(host).time).toBe("00:30");
    expect(restTimer(host).running).toBe(false);
    const saved = JSON.parse(
      storage.get("zaymax.active-session.v1")!,
    ) as ActiveSession;
    expect(saved.restRemaining).toBe(30);
    expect(saved.restEndsAt).toBeUndefined();
    expect(saved.restSeconds).toBe(90);
    expect(mocks.syncNotification).not.toHaveBeenCalled();
  });

  it("keeps a quick extend/pause/resume sequence tied to the latest session state", async () => {
    storage.set(
      "zaymax.active-session.v1",
      JSON.stringify({
        ...session,
        restRemaining: 90,
        restEndsAt: new Date(now.getTime() + 90_000).toISOString(),
      }),
    );
    const host = new ScreenHost();
    await host.settle();
    const controls = restTimer(host);
    controls.onExtend();
    controls.onToggle();
    controls.onToggle();
    await host.settle();
    expect(restTimer(host).time).toBe("02:00");
    expect(restTimer(host).running).toBe(true);
    const saved = JSON.parse(
      storage.get("zaymax.active-session.v1")!,
    ) as ActiveSession;
    expect(saved.restEndsAt).toBe(
      new Date(now.getTime() + 120_000).toISOString(),
    );
    expect(saved.restSeconds).toBe(90);
  });

  it.each([true, false])(
    "caps a running=%s extension at ten minutes",
    async (running) => {
      storage.set(
        "zaymax.active-session.v1",
        JSON.stringify({
          ...session,
          restRemaining: 590,
          restEndsAt: running
            ? new Date(now.getTime() + 590_000).toISOString()
            : undefined,
        }),
      );
      const host = new ScreenHost();
      await host.settle();
      const extend = restTimer(host).onExtend;
      extend();
      extend();
      await host.settle();
      expect(restTimer(host).time).toBe("10:00");
      expect(restTimer(host).extendDisabled).toBe(true);
      const saved = JSON.parse(
        storage.get("zaymax.active-session.v1")!,
      ) as ActiveSession;
      expect(saved.restRemaining).toBe(600);
      expect(saved.restSeconds).toBe(90);
      expect(saved.restEndsAt).toBe(
        running ? new Date(now.getTime() + 600_000).toISOString() : undefined,
      );
    },
  );

  it("does not flush the old deadline when extended immediately before it expires", async () => {
    storage.set(
      "zaymax.active-session.v1",
      JSON.stringify({
        ...session,
        restRemaining: 2,
        restEndsAt: new Date(now.getTime() + 2000).toISOString(),
      }),
    );
    const host = new ScreenHost();
    await host.settle();
    vi.advanceTimersByTime(1500);
    restTimer(host).onExtend();
    vi.advanceTimersByTime(500);
    expect(mocks.flushForeground).not.toHaveBeenCalled();
    await host.settle();
    vi.advanceTimersByTime(30_000);
    await host.settle();
    expect(mocks.flushForeground).toHaveBeenCalledOnce();
    expect(mocks.flushForeground).toHaveBeenCalledWith(
      new Date(now.getTime() + 32_000).toISOString(),
    );
  });

  it("cancels an extended deadline immediately on reset and ignores extension callbacks while finishing", async () => {
    storage.set(
      "zaymax.active-session.v1",
      JSON.stringify({
        ...session,
        restRemaining: 90,
        restEndsAt: new Date(now.getTime() + 90_000).toISOString(),
      }),
    );
    const host = new ScreenHost();
    await host.settle();
    const controls = restTimer(host);
    controls.onExtend();
    mocks.cancelNotification.mockClear();
    controls.onReset();
    expect(mocks.cancelNotification).toHaveBeenCalledOnce();
    await host.settle();
    expect(restTimer(host).time).toBe("00:00");
    const before = mocks.syncNotification.mock.calls.length;
    button(host, "Gut Genau richtig")();
    controls.onExtend();
    await host.settle();
    controls.onExtend();
    await host.settle();
    expect(mocks.syncNotification.mock.calls.length).toBe(before);
    expect(storage.has("zaymax.active-session.v1")).toBe(false);
    expect(readHistory()).toHaveLength(1);
  });

  it("ignores a stale +30 callback after local workout data replacement", async () => {
    const host = new ScreenHost();
    await host.settle();
    const extend = restTimer(host).onExtend;
    await runWorkoutDataTask(
      async () => {
        storage.set("zaymax.active-session.v1", "restored-session");
      },
      { replaceData: true },
    );
    const notificationsBefore = mocks.syncNotification.mock.calls.length;
    extend();
    await host.settle();
    expect(storage.get("zaymax.active-session.v1")).toBe("restored-session");
    expect(mocks.syncNotification.mock.calls.length).toBe(notificationsBefore);
  });

  it("hides and stops the rest timer when disabled without stopping workout duration", async () => {
    storage.set(
      "zaymax.settings.v1",
      JSON.stringify({
        restSeconds: 90,
        weightUnit: "kg",
        restTimerEnabled: false,
      }),
    );
    storage.set(
      "zaymax.active-session.v1",
      JSON.stringify({
        ...session,
        completedSets: { bench: [false] },
        restRemaining: 90,
        restEndsAt: new Date(now.getTime() + 90_000).toISOString(),
      }),
    );
    const host = new ScreenHost();
    await host.settle();
    expect(
      nodes(host.tree).some((node) => node.type === "WorkoutRestDock"),
    ).toBe(false);
    expect(textOf(host.tree)).not.toContain("Pause starten");
    nodes(host.tree).find(
      (node) => node.props.accessibilityRole === "checkbox",
    )!.props.onPress!();
    await host.settle();
    const saved = JSON.parse(
      storage.get("zaymax.active-session.v1")!,
    ) as ActiveSession;
    expect(saved.restEndsAt).toBeUndefined();
    expect(saved.restRemaining).toBe(0);
    expect(saved.startedAt).toBe(session.startedAt);
    expect(mocks.syncNotification).not.toHaveBeenCalled();
  });

  it("rewards a performed improvement once, not edits or repeated checking", async () => {
    storage.set(
      "zaymax.active-session.v1",
      JSON.stringify({ ...session, completedSets: { bench: [false] } }),
    );
    const host = new ScreenHost();
    await host.settle();
    expect(mocks.sound).not.toHaveBeenCalled();
    const field = nodes(host.tree).find(
      (node) =>
        typeof node.type === "function" && node.type.name === "NumberField",
    )!;
    (field.props.onChange as (value: number) => void)(14);
    await host.settle();
    expect(mocks.sound).not.toHaveBeenCalled();
    for (let i = 0; i < 3; i++) {
      nodes(host.tree).find(
        (node) => node.props.accessibilityRole === "checkbox",
      )!.props.onPress!();
      await host.settle();
    }
    expect(mocks.sound).toHaveBeenCalledOnce();
    expect(mocks.sound.mock.lastCall?.[0]).toBe("improvement");
  });

  it("flushes the global timer cue exactly once before cancelling its reminder", async () => {
    storage.set(
      "zaymax.active-session.v1",
      JSON.stringify({
        ...session,
        restRemaining: 2,
        restEndsAt: new Date(now.getTime() + 2_000).toISOString(),
      }),
    );
    const host = new ScreenHost();
    await host.settle();
    vi.advanceTimersByTime(2_000);
    await host.settle();
    vi.advanceTimersByTime(5_000);
    await host.settle();
    expect(mocks.flushForeground).toHaveBeenCalledOnce();
    expect(mocks.flushForeground).toHaveBeenCalledWith(
      new Date(now.getTime() + 2_000).toISOString(),
    );
    expect(mocks.cancelNotification).toHaveBeenCalled();
  });

  it("matches the exact exercise ID before same-name history for extra-set feedback", async () => {
    const exercise = {
      ...workout.exercises[0],
      sets: 3,
      repsPerSet: [10, 10, 10],
      weightsPerSetKg: [50, 50, 50],
    };
    storage.set(
      "zaymax.workouts.builder.v1",
      JSON.stringify([{ ...workout, exercises: [exercise] }]),
    );
    const values = Array.from({ length: 3 }, () => ({
      reps: 10,
      weightKg: 50,
    }));
    storage.set(
      "zaymax.active-session.v1",
      JSON.stringify({
        ...session,
        setValues: { bench: values },
        baselineSetValues: { bench: values },
        completedSets: { bench: [false, false, false] },
      }),
    );
    storage.set(
      "zaymax.workout-history.v1",
      JSON.stringify([
        {
          id: "last",
          workoutId: "push",
          workoutTitle: "Push",
          completedAt: "2026-09-10T18:00:00Z",
          exercises: [
            {
              exerciseId: "different",
              name: exercise.name,
              sets: [{ setNumber: 1, reps: 10, weightKg: 50 }],
            },
            {
              exerciseId: "bench",
              name: exercise.name,
              sets: values.map((value, index) => ({
                ...value,
                setNumber: index + 1,
              })),
            },
          ],
        },
      ]),
    );
    const host = new ScreenHost();
    await host.settle();
    // Focus mode exposes one checkbox for the focused set and advances to the
    // next open set after each completion, so two presses complete both sets.
    for (let index = 0; index < 2; index++) {
      nodes(host.tree).find(
        (node) => node.props.accessibilityRole === "checkbox",
      )!.props.onPress!();
      await host.settle();
    }
    expect(mocks.sound.mock.calls.map((call) => call[0])).toEqual([
      "setComplete",
      "setComplete",
    ]);
  });

  it("does not repeat a rest cue when unlocking immediately after its deadline", async () => {
    storage.set(
      "zaymax.active-session.v1",
      JSON.stringify({
        ...session,
        restRemaining: 2,
        restEndsAt: new Date(now.getTime() + 2_000).toISOString(),
      }),
    );
    const host = new ScreenHost();
    await host.settle();
    mocks.appState.currentState = "background";
    for (const listener of mocks.appStateListeners) listener("background");
    // JS is suspended: move wall time without executing timer callbacks.
    vi.setSystemTime(now.getTime() + 2_100);
    mocks.appState.currentState = "active";
    for (const listener of mocks.appStateListeners) listener("active");
    vi.advanceTimersByTime(1_000);
    await host.settle();
    expect(mocks.sound).not.toHaveBeenCalled();
  });

  it("only rewards completion after the workout was saved successfully", async () => {
    const host = new ScreenHost();
    await host.settle();
    mocks.multiSet.mockRejectedValueOnce(new Error("disk-full"));
    button(host, "Gut Genau richtig")();
    await host.settle();
    expect(mocks.sound).not.toHaveBeenCalled();
    button(host, "Gut Genau richtig")();
    await host.settle();
    expect(readHistory()).toHaveLength(1);
    expect(
      mocks.sound.mock.calls.filter((call) => call[0] === "workoutComplete"),
    ).toHaveLength(1);
  });

  it("does not turn a checked zero-repetition set into a saved weight record or invalid plan", async () => {
    const host = new ScreenHost();
    await host.settle();
    const repsField = nodes(host.tree).find(
      (node) =>
        typeof node.type === "function" &&
        node.type.name === "NumberField" &&
        node.props.integer,
    )!;
    (repsField.props.onChange as (value: number) => void)(0);
    await host.settle();
    const before = storage.get("zaymax.workouts.builder.v1");
    button(host, "Gut Genau richtig")();
    await host.settle();
    expect(readHistory()).toEqual([]);
    expect(storage.get("zaymax.workouts.builder.v1")).toBe(before);
    expect(storage.has("zaymax.active-session.v1")).toBe(true);
    expect(mocks.alert).toHaveBeenCalled();
    (repsField.props.onChange as (value: number) => void)(12);
    await host.settle();
    button(host, "Gut Genau richtig")();
    await host.settle();
    expect(readHistory()).toHaveLength(1);
    expect(readHistory()[0].exercises[0].sets[0].reps).toBe(12);
  });

  it("still allows skipped zero-repetition drafts without recording them as performed sets", async () => {
    const original = JSON.parse(storage.get("zaymax.workouts.builder.v1")!)[0];
    storage.set(
      "zaymax.active-session.v1",
      JSON.stringify({
        ...session,
        skippedExercises: { bench: true },
        setValues: { bench: [{ reps: 0, weightKg: 55 }] },
      }),
    );
    const host = new ScreenHost();
    await host.settle();
    button(host, "Gut Genau richtig")();
    await host.settle();
    expect(readHistory()[0].personalBestCount).toBe(0);
    expect(readHistory()[0].exercises[0]).toMatchObject({
      skipped: true,
      sets: [],
    });
    expect(
      JSON.parse(storage.get("zaymax.workouts.builder.v1")!)[0].completedAt,
    ).toBe(original.completedAt);
  });
  it("resumes only after previous pending session writes have finished", async () => {
    let release!: () => void;
    const blocked = new Promise<void>((resolve) => {
      release = resolve;
    });
    mocks.setItem.mockImplementationOnce(async (key: string, value: string) => {
      await blocked;
      storage.set(key, value);
    });
    const latest = {
      ...session,
      setValues: { bench: [{ reps: 17, weightKg: 61.25 }] },
    };
    const pending = saveActiveSession(latest);
    const host = new ScreenHost();
    await host.settle();
    expect(textOf(host.tree)).toContain("Training wird geladen");
    release();
    await pending;
    await host.settle();
    expect(
      (JSON.parse(storage.get("zaymax.active-session.v1")!) as ActiveSession)
        .setValues.bench,
    ).toEqual(latest.setValues.bench);
  });

  it("preserves the latest input when cancelling fails before its persistence effect", async () => {
    const host = new ScreenHost();
    await host.settle();
    const field = nodes(host.tree).find(
      (node) =>
        typeof node.type === "function" && node.type.name === "NumberField",
    )!;
    (field.props.onChange as (value: number) => void)(17);
    mocks.removeItem.mockRejectedValueOnce(new Error("remove-failed"));
    button(host, "Training abbrechen")();
    const choices = mocks.alert.mock.lastCall?.[2] as {
      style?: string;
      onPress?: () => void;
    }[];
    choices.find((choice) => choice.style === "destructive")?.onPress?.();
    await host.settle();
    expect(
      (JSON.parse(storage.get("zaymax.active-session.v1")!) as ActiveSession)
        .setValues.bench[0].reps,
    ).toBe(17);
    expect(readHistory()).toEqual([]);
    expect(mocks.router.replace).not.toHaveBeenCalled();
  });

  it("does not resurrect or complete a stale mounted session after a data replacement", async () => {
    const host = new ScreenHost();
    await host.settle();
    const complete = button(host, "Gut Genau richtig");
    const field = nodes(host.tree).find(
      (node) =>
        typeof node.type === "function" && node.type.name === "NumberField",
    )!;
    await runWorkoutDataTask(
      async () => {
        storage.clear();
        storage.set("zaymax.active-session.v1", "restored-session");
      },
      { replaceData: true },
    );
    (field.props.onChange as (value: number) => void)(20);
    await host.settle();
    complete();
    await host.settle();
    expect(storage.get("zaymax.active-session.v1")).toBe("restored-session");
    expect(readHistory()).toEqual([]);
    expect(mocks.multiSet).not.toHaveBeenCalled();
  });

  it("applies the weight limit in kilograms, including edits to permitted large pounds values", async () => {
    storage.set(
      "zaymax.settings.v1",
      JSON.stringify({ restSeconds: 90, weightUnit: "lbs" }),
    );
    const host = new ScreenHost();
    await host.settle();
    const weightField = nodes(host.tree).find(
      (node) =>
        typeof node.type === "function" &&
        node.type.name === "NumberField" &&
        String(node.props.label).includes("Gewicht"),
    )!;
    (weightField.props.onChange as (value: number) => void)(6000.25);
    await host.settle();
    const saved = JSON.parse(
      storage.get("zaymax.active-session.v1")!,
    ) as ActiveSession;
    expect(saved.setValues.bench[0].weightKg).toBeCloseTo(6000.25 / 2.20462);
    (weightField.props.onChange as (value: number) => void)(12000);
    await host.settle();
    expect(
      (JSON.parse(storage.get("zaymax.active-session.v1")!) as ActiveSession)
        .setValues.bench[0].weightKg,
    ).toBe(5000);
  });

  it("uses the last performed set as baseline when the latest workout skipped the exercise", async () => {
    storage.delete("zaymax.active-session.v1");
    const older: WorkoutHistoryEntry = {
      id: "older",
      workoutId: "push",
      workoutTitle: "Push",
      completedAt: "2026-09-08T18:00:00Z",
      exercises: [
        {
          exerciseId: "bench",
          name: "Brustpresse",
          sets: [{ setNumber: 1, reps: 8, weightKg: 40 }],
        },
      ],
    };
    const skipped: WorkoutHistoryEntry = {
      ...older,
      id: "newer",
      completedAt: "2026-09-10T18:00:00Z",
      exercises: [
        { exerciseId: "bench", name: "Brustpresse", skipped: true, sets: [] },
      ],
    };
    storage.set("zaymax.workout-history.v1", JSON.stringify([skipped, older]));
    const host = new ScreenHost();
    await host.settle();
    const started = JSON.parse(
      storage.get("zaymax.active-session.v1")!,
    ) as ActiveSession;
    expect(started.baselineSetValues.bench).toEqual([
      { reps: 8, weightKg: 40 },
    ]);
    expect(started.setValues.bench).toEqual([{ reps: 10, weightKg: 50 }]);
  });

  it("keeps a typed decimal draft but displays +/- changes while the input is focused", async () => {
    const screen = new ScreenHost();
    await screen.settle();
    const field = nodes(screen.tree).find(
      (node) =>
        typeof node.type === "function" &&
        node.type.name === "NumberField" &&
        String(node.props.label).includes("Gewicht"),
    );
    expect(field).toBeDefined();
    const Component = field!.type as (
      props: Record<string, unknown>,
    ) => unknown;
    let props = {
      ...field!.props,
      value: 20.25,
      onChange: (value: number) => {
        props.value = value;
      },
      onIncrease: () => {
        props.value += 1;
      },
    };
    const host = new ScreenHost(() => Component(props));
    const input = () =>
      nodes(host.tree).find((node) => node.type === "TextInput")!.props;
    await host.settle();
    (input().onFocus as () => void)();
    await host.settle();
    (input().onChangeText as (value: string) => void)("22,");
    await host.settle();
    expect(input().value).toBe("22,");
    nodes(host.tree).find((node) =>
      String(node.props.accessibilityLabel).endsWith("erhöhen"),
    )!.props.onPress!();
    await host.settle();
    expect(props.value).toBe(23);
    expect(input().value).toBe("23");
    (input().onChangeText as (value: string) => void)("30,15");
    await host.settle();
    nodes(host.tree).find((node) =>
      String(node.props.accessibilityLabel).endsWith("erhöhen"),
    )!.props.onPress!();
    await host.settle();
    expect(input().value).toBe("31,15");
  });

  it("does not finalize again when a delayed old effort callback arrives after success", async () => {
    const host = new ScreenHost();
    await host.settle();
    const complete = button(host, "Gut Genau richtig");
    complete();
    await host.settle();
    expect(readHistory()).toHaveLength(1);
    complete();
    await host.settle();
    expect(readHistory()).toHaveLength(1);
    expect(storage.has("zaymax.active-session.v1")).toBe(false);
  });

  it("does not resurrect the saved session on a later translation rerender of the summary", async () => {
    const host = new ScreenHost();
    await host.settle();
    button(host, "Gut Genau richtig")();
    await host.settle();
    expect(storage.has("zaymax.active-session.v1")).toBe(false);
    mocks.locale.t = (de: string) => de;
    await host.settle();
    expect(storage.has("zaymax.active-session.v1")).toBe(false);
  });

  it("stops the rest timer when the workout is completed", async () => {
    storage.set(
      "zaymax.active-session.v1",
      JSON.stringify({
        ...session,
        restRemaining: 90,
        restEndsAt: new Date(now.getTime() + 90_000).toISOString(),
      }),
    );
    const host = new ScreenHost();
    await host.settle();
    button(host, "Gut Genau richtig")();
    await host.settle();
    mocks.warning.mockClear();
    vi.advanceTimersByTime(100_000);
    await host.settle();
    expect(mocks.warning).not.toHaveBeenCalled();
  });

  it("aborts without history or template changes and ignores stale completion callbacks", async () => {
    const host = new ScreenHost();
    await host.settle();
    const complete = button(host, "Gut Genau richtig");
    const before = storage.get("zaymax.workouts.builder.v1");
    button(host, "Training abbrechen")();
    const choices = mocks.alert.mock.lastCall?.[2] as {
      style?: string;
      onPress?: () => void;
    }[];
    choices.find((choice) => choice.style === "destructive")?.onPress?.();
    await host.settle();
    complete();
    await host.settle();
    expect(readHistory()).toEqual([]);
    expect(storage.get("zaymax.workouts.builder.v1")).toBe(before);
    expect(storage.has("zaymax.active-session.v1")).toBe(false);
    expect(mocks.sound).not.toHaveBeenCalled();
    expect(mocks.cancelNotification).toHaveBeenCalled();
  });
});

describe("progressive overload and finish moment", () => {
  const lastTime = (reps: number, weightKg = 50): WorkoutHistoryEntry => ({
    id: "last",
    workoutId: "push",
    workoutTitle: "Push",
    completedAt: "2026-09-10T18:00:00Z",
    exercises: [
      {
        exerciseId: "bench",
        name: "Brustpresse",
        sets: [{ setNumber: 1, reps, weightKg }],
      },
    ],
  });
  const suggestionChip = (host: ScreenHost) =>
    nodes(host.tree).find(
      (node) => node.props.testID === "active-weight-suggestion",
    );
  const weightField = (host: ScreenHost) =>
    nodes(host.tree).filter(
      (node) =>
        typeof node.type === "function" && node.type.name === "NumberField",
    )[1];

  it("automatically progresses the next workout only when enabled and preserves the baseline on resume", async () => {
    storage.delete("zaymax.active-session.v1");
    storage.set("zaymax.workout-history.v1", JSON.stringify([lastTime(10)]));
    storage.set(
      "zaymax.settings.v1",
      JSON.stringify({
        restSeconds: 90,
        weightUnit: "kg",
        smartProgression: {
          enabled: true,
          mode: "balanced",
          strength: true,
          cardio: true,
        },
      }),
    );
    const host = new ScreenHost();
    await host.settle();
    expect(suggestionChip(host)).toBeUndefined();
    expect(weightField(host).props.value).toBe(50);
    const saved = JSON.parse(
      storage.get("zaymax.active-session.v1")!,
    ) as ActiveSession;
    expect(saved.setValues.bench).toEqual([{ reps: 11, weightKg: 50 }]);
    expect(saved.baselineSetValues.bench).toEqual([{ reps: 10, weightKg: 50 }]);
    expect(saved.progressionSets?.bench).toEqual(saved.setValues.bench);
    expect(
      nodes(host.tree).some(
        (node) => node.props.testID === "active-smart-progression",
      ),
    ).toBe(true);
    host.unmount();
    const resumed = new ScreenHost();
    await resumed.settle();
    expect(
      JSON.parse(storage.get("zaymax.active-session.v1")!).setValues.bench,
    ).toEqual(saved.setValues.bench);
  });

  it("leaves new workouts unchanged by default", async () => {
    storage.delete("zaymax.active-session.v1");
    storage.set("zaymax.workout-history.v1", JSON.stringify([lastTime(10)]));
    const host = new ScreenHost();
    await host.settle();
    expect(suggestionChip(host)).toBeUndefined();
    expect(
      JSON.parse(storage.get("zaymax.active-session.v1")!).setValues.bench,
    ).toEqual([{ reps: 10, weightKg: 50 }]);
  });
  it("shows a new top weight on the finish moment", async () => {
    storage.set("zaymax.workout-history.v1", JSON.stringify([lastTime(10)]));
    const host = new ScreenHost();
    await host.settle();
    expect(
      nodes(host.tree).some(
        (node) => node.props.testID === "workout-finish-records",
      ),
    ).toBe(false);
    button(host, "Gut Genau richtig")();
    await host.settle();
    const records = nodes(host.tree).find(
      (node) => node.props.testID === "workout-finish-records",
    );
    expect(records).toBeDefined();
    expect(textOf(records)).toContain("Neues Höchstgewicht");
    expect(textOf(records)).toContain("Brustpresse");
    expect(
      nodes(host.tree).filter(
        (node) => node.props.testID === "workout-finish-record",
      ),
    ).toHaveLength(1);
  });
});
