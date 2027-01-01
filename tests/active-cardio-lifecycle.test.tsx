vi.mock("@/components/exercise-guide", () => ({ ExerciseGuide: () => null }));
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import ActiveWorkoutScreen from "../app/workout/active/[id]";
import WorkoutEditorScreen from "../app/workout/[id]";
import { ExerciseGuide } from "@/components/exercise-guide";
import { exerciseCatalog } from "../lib/training-coach";
import { runWorkoutDataTask } from "../lib/workouts";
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

// Exercise the real active screen, session mutations and storage finalization.
// Only native presentation/side effects are mocked, as in the strength suite.
const cardioExercise: Workout["exercises"][number] = {
  id: "run",
  name: "Laufband",
  kind: "cardio",
  sets: 0,
  reps: 0,
  repsPerSet: [],
  weightsPerSetKg: [],
  cardio: { durationSeconds: 1800, distanceKm: 3, inclinePercent: 5 },
};
function seedCardio(
  exercises: Workout["exercises"] = [cardioExercise],
  overrides: Partial<ActiveSession> = {},
) {
  storage.set(
    "zaymax.workouts.builder.v1",
    JSON.stringify([{ ...workout, exercises }]),
  );
  storage.set(
    "zaymax.active-session.v1",
    JSON.stringify({
      ...session,
      setValues: {},
      baselineSetValues: {},
      completedSets: {},
      cardioValues: { run: { durationSeconds: 0 } },
      ...overrides,
    }),
  );
}
function cardio(host: ScreenHost) {
  const node = nodes(host.tree).find(
    (node) =>
      typeof node.type === "function" && node.type.name === "ActiveCardio",
  );
  if (!node) throw new Error("Missing focused Cardio exercise");
  return node.props as {
    exercise: Workout["exercises"][number];
    value: {
      durationSeconds: number;
      startedAt?: string;
      completed?: boolean;
      distanceKm?: number;
      inclinePercent?: number;
      speedKmh?: number;
    };
    now: number;
    onChange: (patch: {
      durationSeconds?: number;
      distanceKm?: number;
      inclinePercent?: number;
      speedKmh?: number;
    }) => void;
    onToggle: () => void;
    onComplete: () => void;
    onSkip: () => void;
  };
}
const readSession = () =>
  JSON.parse(storage.get("zaymax.active-session.v1")!) as ActiveSession;

describe("Cardio workout lifecycle", () => {
  it("can pause even while an optional distance draft is invalid", async () => {
    seedCardio();
    const host = new ScreenHost();
    await host.settle();
    cardio(host).onToggle();
    await host.settle();
    vi.setSystemTime(new Date(now.getTime() + 50_000));
    cardio(host).onChange({ distanceKm: NaN });
    cardio(host).onToggle();
    await host.settle();
    expect(readSession().cardioValues?.run.startedAt).toBeUndefined();
    expect(readSession().cardioValues?.run.durationSeconds).toBe(50);
  });

  it("ignores a stale completion callback after skipping cardio", async () => {
    seedCardio();
    const host = new ScreenHost();
    await host.settle();
    cardio(host).onChange({ durationSeconds: 100 });
    const staleComplete = cardio(host).onComplete;
    const active = nodes(host.tree).find(
      (node) =>
        typeof node.type === "function" && node.type.name === "ActiveCardio",
    )!;
    (active.props.onSkip as () => void)();
    staleComplete();
    await host.settle();
    expect(readSession().skippedExercises.run).toBe(true);
    expect(readSession().cardioValues?.run.completed).toBe(false);
    expect(mocks.sound).not.toHaveBeenCalled();
  });

  it("saves cardio edits in the same event without requiring strength repetitions", async () => {
    storage.delete("zaymax.active-session.v1");
    storage.set(
      "zaymax.workouts.builder.v1",
      JSON.stringify([
        {
          ...workout,
          exercises: [{ ...cardioExercise, reps: 0, repsPerSet: [0] }],
        },
      ]),
    );
    const host = new ScreenHost(WorkoutEditorScreen);
    await host.settle();
    const card = nodes(host.tree).find(
      (node) =>
        typeof node.type === "function" && node.type.name === "ExerciseCard",
    )!;
    (card.props.onChange as (patch: unknown) => void)({
      cardio: {
        durationSeconds: 150,
        distanceKm: 2.4,
        inclinePercent: undefined,
      },
    });
    button(host, "Workout speichern")();
    await host.settle();
    const saved = JSON.parse(storage.get("zaymax.workouts.builder.v1")!)[0];
    expect(saved.exercises[0]).toMatchObject({
      kind: "cardio",
      cardio: { durationSeconds: 150, distanceKm: 2.4 },
    });
    expect(saved.exercises[0].cardio.inclinePercent).toBeUndefined();
    expect(mocks.alert).not.toHaveBeenCalled();
  });

  it("catalog replacement in the editor gets a new identity and clears equipment-specific targets", async () => {
    storage.delete("zaymax.active-session.v1");
    storage.set(
      "zaymax.workouts.builder.v1",
      JSON.stringify([{ ...workout, exercises: [cardioExercise] }]),
    );
    const host = new ScreenHost(WorkoutEditorScreen);
    await host.settle();
    const card = nodes(host.tree).find(
      (node) =>
        typeof node.type === "function" && node.type.name === "ExerciseCard",
    )!;
    const rendered = (card.type as (props: typeof card.props) => unknown)(
      card.props,
    );
    const guide = nodes(rendered).find((node) => node.type === ExerciseGuide)!;
    const alternative = exerciseCatalog.find((item) => item.id === "bike")!;
    (guide.props.onSelect as (item: typeof alternative) => void)(alternative);
    button(host, "Workout speichern")();
    await host.settle();
    const saved = JSON.parse(storage.get("zaymax.workouts.builder.v1")!)[0]
      .exercises[0];
    expect(saved.id).not.toBe(cardioExercise.id);
    expect(saved.name).toBe("Fahrradergometer");
    expect(saved.cardio).toEqual({
      durationSeconds: cardioExercise.cardio!.durationSeconds,
    });
  });

  it("rejects invalid cardio input before normalization can erase it", async () => {
    storage.delete("zaymax.active-session.v1");
    storage.set(
      "zaymax.workouts.builder.v1",
      JSON.stringify([{ ...workout, exercises: [cardioExercise] }]),
    );
    const before = storage.get("zaymax.workouts.builder.v1");
    const host = new ScreenHost(WorkoutEditorScreen);
    await host.settle();
    const card = nodes(host.tree).find(
      (node) =>
        typeof node.type === "function" && node.type.name === "ExerciseCard",
    )!;
    (card.props.onChange as (patch: unknown) => void)({
      cardio: { durationSeconds: 60, distanceKm: NaN },
    });
    button(host, "Workout speichern")();
    await host.settle();
    expect(mocks.alert).toHaveBeenCalledWith(
      "Cardio-Werte prüfen",
      expect.any(String),
    );
    expect(storage.get("zaymax.workouts.builder.v1")).toBe(before);
  });

  it("saves manually entered pure Cardio and its story without strength sets or PRs", async () => {
    seedCardio();
    const host = new ScreenHost();
    await host.settle();
    expect(cardio(host).value.durationSeconds).toBe(0); // target is not a performed value
    const finish = button(host, "Workout beenden");
    cardio(host).onChange({
      durationSeconds: 1200,
      distanceKm: 2.4,
      speedKmh: 9.5,
      inclinePercent: 5,
    });
    cardio(host).onComplete(); // same-frame input and completion must use the live ref
    finish();
    expect(mocks.alert).not.toHaveBeenCalled();
    await host.settle();
    button(host, "Gut Genau richtig")();
    await host.settle();
    const saved = readHistory();
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({
      completedSetCount: 0,
      totalVolumeKg: 0,
      personalBestCount: 0,
      completedCardioCount: 1,
      cardioDurationSeconds: 1200,
      cardioDistanceKm: 2.4,
      exercises: [
        {
          exerciseId: "run",
          kind: "cardio",
          sets: [],
          cardio: {
            durationSeconds: 1200,
            distanceKm: 2.4,
            speedKmh: 9.5,
            inclinePercent: 5,
          },
        },
      ],
    });
    expect(storage.has("zaymax.active-session.v1")).toBe(false);
    const story = nodes(host.tree).find(
      (node) => node.type === "TrainingStory",
    )!;
    expect(story.props.data).toMatchObject({
      completedSets: 0,
      completedCardioCount: 1,
      cardioDurationSeconds: 1200,
      cardioDistanceKm: 2.4,
    });
  });

  it("advances strength → Cardio → strength and clears rest after manual Cardio completion", async () => {
    const nextStrength = { ...workout.exercises[0], id: "row", name: "Rudern" };
    seedCardio([workout.exercises[0], cardioExercise, nextStrength], {
      setValues: {
        bench: [{ reps: 10, weightKg: 50 }],
        row: [{ reps: 10, weightKg: 50 }],
      },
      baselineSetValues: {
        bench: [{ reps: 10, weightKg: 50 }],
        row: [{ reps: 10, weightKg: 50 }],
      },
      completedSets: { bench: [false], row: [false] },
    });
    const host = new ScreenHost();
    await host.settle();
    nodes(host.tree).find(
      (node) => node.props.accessibilityRole === "checkbox",
    )!.props.onPress!();
    await host.settle();
    expect(cardio(host).exercise.id).toBe("run");
    cardio(host).onChange({ durationSeconds: 900 });
    cardio(host).onComplete();
    await host.settle();
    expect(readSession().cardioValues?.run).toMatchObject({
      completed: true,
      durationSeconds: 900,
    });
    const selected = nodes(host.tree).find(
      (node) =>
        String(node.props.accessibilityLabel ?? "").startsWith(
          "Rudern öffnen",
        ) &&
        (node.props.accessibilityState as { selected?: boolean } | undefined)
          ?.selected,
    );
    expect(textOf(selected)).toContain("Rudern");
    expect(restTimer(host).running).toBe(false);
    expect(readSession().restEndsAt).toBeUndefined();
    expect(readSession().restRemaining).toBe(0);
    nodes(host.tree).find(
      (node) => node.props.accessibilityRole === "checkbox",
    )!.props.onPress!();
    button(host, "Workout beenden")();
    await host.settle();
    button(host, "Gut Genau richtig")();
    await host.settle();
    expect(readHistory()[0]).toMatchObject({
      completedSetCount: 2,
      completedCardioCount: 1,
      cardioDurationSeconds: 900,
      totalVolumeKg: 1000,
    });
  });

  it("resumes a running timestamp across unmount and background time exactly once", async () => {
    const startedAt = new Date(now.getTime() - 30_000).toISOString();
    seedCardio([cardioExercise], {
      cardioValues: { run: { durationSeconds: 120, startedAt } },
    });
    const first = new ScreenHost();
    await first.settle();
    expect(cardio(first).value.startedAt).toBe(startedAt);
    mocks.appState.currentState = "background";
    for (const listener of mocks.appStateListeners) listener("background");
    first.unmount();
    await runWorkoutDataTask(async () => undefined);
    expect(readSession().cardioValues?.run.startedAt).toBe(startedAt);
    vi.setSystemTime(new Date(now.getTime() + 120_000));
    mocks.appState.currentState = "active";
    const resumed = new ScreenHost();
    await resumed.settle();
    cardio(resumed).onComplete();
    await resumed.settle();
    expect(readSession().cardioValues?.run).toMatchObject({
      durationSeconds: 270,
      completed: true,
    });
    expect(readSession().cardioValues?.run.startedAt).toBeUndefined();
    button(resumed, "Workout beenden")();
    await resumed.settle();
    button(resumed, "Gut Genau richtig")();
    await resumed.settle();
    expect(readHistory()[0].cardioDurationSeconds).toBe(270);
  });

  it("reopens a mixed workout at the running cardio instead of an earlier unfinished strength set", async () => {
    seedCardio([workout.exercises[0], cardioExercise], {
      setValues: { bench: [{ reps: 10, weightKg: 50 }] },
      completedSets: { bench: [false] },
    });
    const first = new ScreenHost();
    await first.settle();
    nodes(first.tree).find((node) =>
      String(node.props.accessibilityLabel ?? "").startsWith(
        "Laufband, Cardio",
      ),
    )!.props.onPress!();
    await first.settle();
    cardio(first).onToggle();
    await first.settle();
    first.unmount();
    await runWorkoutDataTask(async () => undefined);
    vi.setSystemTime(new Date(now.getTime() + 90_000));
    const resumed = new ScreenHost();
    await resumed.settle();
    expect(cardio(resumed).value.startedAt).toBe(now.toISOString());
    cardio(resumed).onToggle();
    await resumed.settle();
    expect(readSession().cardioValues?.run.durationSeconds).toBe(90);
    expect(readSession().completedSets.bench).toEqual([false]);
  });

  it("does not complete zero or invalid Cardio values", async () => {
    seedCardio();
    const host = new ScreenHost();
    await host.settle();
    cardio(host).onComplete();
    await host.settle();
    expect(readSession().cardioValues?.run.completed).not.toBe(true);
    cardio(host).onChange({ durationSeconds: NaN });
    cardio(host).onComplete();
    button(host, "Workout beenden")();
    expect(mocks.alert).toHaveBeenCalledWith(
      "Workout noch nicht fertig",
      expect.stringContaining("Cardio"),
      expect.any(Array),
    );
    expect(readHistory()).toHaveLength(0);
  });

  it("pauses running Cardio when a different exercise is selected", async () => {
    seedCardio([cardioExercise, workout.exercises[0]], {
      setValues: { bench: [{ reps: 10, weightKg: 50 }] },
      completedSets: { bench: [false] },
    });
    const host = new ScreenHost();
    await host.settle();
    cardio(host).onToggle();
    await host.settle();
    vi.setSystemTime(new Date(now.getTime() + 75_000));
    nodes(host.tree).find((node) =>
      String(node.props.accessibilityLabel ?? "").startsWith(
        "Brustpresse öffnen",
      ),
    )!.props.onPress!();
    await host.settle();
    expect(readSession().cardioValues?.run.durationSeconds).toBe(75);
    expect(readSession().cardioValues?.run.startedAt).toBeUndefined();
    expect(readSession().cardioValues?.run.completed).not.toBe(true);
  });
});
