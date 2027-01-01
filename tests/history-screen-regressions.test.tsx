import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import TrainingHistoryScreen from "../app/training-history";
import ExerciseHistoryScreen from "../app/exercise-history";
import type { WorkoutHistoryEntry } from "../lib/workouts";

const mocks = vi.hoisted(() => ({
  useState: vi.fn(),
  useRef: vi.fn(),
  useCallback: vi.fn(),
  useMemo: vi.fn(),
  useFocusEffect: vi.fn(),
  loadWorkoutHistory: vi.fn(),
  loadSettings: vi.fn(),
  dataGeneration: 0,
  tap: vi.fn(),
  router: { back: vi.fn(), push: vi.fn() },
  params: { exerciseId: "bench", name: "Brustpresse" } as {
    exerciseId?: string | string[];
    name?: string | string[];
    kind?: string | string[];
  },
  reduceMotion: false,
  language: "de" as "de" | "en" | "pl",
}));
vi.mock("react", () => ({
  useState: mocks.useState,
  useRef: mocks.useRef,
  useCallback: mocks.useCallback,
  useMemo: mocks.useMemo,
}));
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
  FlatList: "FlatList",
  ScrollView: "ScrollView",
  Pressable: "Pressable",
  View: "View",
  Text: "Text",
  StyleSheet: { hairlineWidth: 0.5 },
  useWindowDimensions: () => ({
    width: 320,
    height: 740,
    fontScale: 1,
    scale: 2,
  }),
}));
vi.mock("expo-router", () => ({
  useFocusEffect: mocks.useFocusEffect,
  useLocalSearchParams: () => mocks.params,
  useRouter: () => mocks.router,
}));
vi.mock("react-native-reanimated", () => {
  const transition = {
    duration: () => transition,
    delay: () => transition,
  };
  return {
    default: { View: "AnimatedView" },
    FadeIn: transition,
    FadeInDown: transition,
  };
});
vi.mock("react-native-svg", () => ({
  default: "Svg",
  Circle: "Circle",
  Line: "Line",
  Polyline: "Polyline",
}));
vi.mock("@/components/glass-material", () => ({
  GlassMaterial: "GlassMaterial",
}));
vi.mock("@/components/glass-button", () => ({ GlassButton: "GlassButton" }));
vi.mock("@/components/gold-accent", () => ({ GoldAccent: "GoldAccent" }));
vi.mock("@/components/screen-container", () => ({
  ScreenContainer: "ScreenContainer",
}));
vi.mock("@/components/ui/icon-symbol", () => ({ IconSymbol: "IconSymbol" }));
vi.mock(
  "@/constants/zaymax-design",
  async () => import("../constants/zaymax-design"),
);
vi.mock(
  "@/lib/workout-duration",
  async () => import("../lib/workout-duration"),
);
vi.mock("@/lib/workout-history", async () => import("../lib/workout-history"));
vi.mock("@/lib/workouts", () => ({
  getWorkoutDataGeneration: () => mocks.dataGeneration,
  loadWorkoutHistory: mocks.loadWorkoutHistory,
  loadSettings: mocks.loadSettings,
  formatDateTime: (date: string) => date,
  displayWeight: (weight: number, unit: string) => `${weight} ${unit}`,
}));
vi.mock("@/hooks/use-colors", () => ({
  useColors: () => ({
    foreground: "white",
    primary: "white",
    muted: "gray",
    border: "gray",
  }),
}));
vi.mock("@/lib/haptics", () => ({ hapticTap: mocks.tap }));
vi.mock("@/lib/glass-preferences", () => ({
  useGlassPreferences: () => ({ reduceMotion: mocks.reduceMotion }),
}));
vi.mock("@/lib/i18n", () => ({
  usesDecimalComma: (language: string) =>
    language === "de" || language === "pl",
  useLanguage: () => ({
    language: mocks.language,
    locale: { de: "de-DE", en: "en-US", pl: "pl-PL" }[mocks.language],
    t: (de: string, en: string, pl?: string) =>
      mocks.language === "de" ? de : mocks.language === "pl" ? (pl ?? en) : en,
  }),
}));

type Node = {
  type: unknown;
  props: { children?: unknown; onPress?: () => void; [key: string]: unknown };
};
type Slot = {
  value: unknown;
  dependencies?: readonly unknown[];
  setter?: (next: unknown) => void;
};
type FocusEffect = () => (() => void) | void;
const equalDeps = (left?: readonly unknown[], right?: readonly unknown[]) =>
  !!left &&
  !!right &&
  left.length === right.length &&
  left.every((value, index) => Object.is(value, right[index]));
const hosts: HistoryHost[] = [];

// Run the actual screen hooks and registered focus callbacks; native primitives
// are represented as a tree, not a replacement implementation of refresh().
class HistoryHost {
  private slots: Slot[] = [];
  private cursor = 0;
  private focused = false;
  private nextFocusEffect?: FocusEffect;
  private activeFocusEffect?: FocusEffect;
  private cleanup?: () => void;
  stateWrites = 0;
  tree: unknown;

  constructor(private screen: () => unknown) {
    hosts.push(this);
    mocks.useState.mockImplementation((initial: unknown) => {
      const index = this.cursor++;
      if (!this.slots[index]) {
        const slot: Slot = {
          value: typeof initial === "function" ? initial() : initial,
        };
        slot.setter = (next) => {
          this.stateWrites += 1;
          slot.value = typeof next === "function" ? next(slot.value) : next;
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
        if (!equalDeps(this.slots[index]?.dependencies, dependencies)) {
          this.slots[index] = { value: callback, dependencies };
        }
        return this.slots[index].value;
      },
    );
    mocks.useMemo.mockImplementation(
      (callback: () => unknown, dependencies: readonly unknown[]) => {
        const index = this.cursor++;
        if (!equalDeps(this.slots[index]?.dependencies, dependencies)) {
          this.slots[index] = { value: callback(), dependencies };
        }
        return this.slots[index].value;
      },
    );
    mocks.useFocusEffect.mockImplementation((effect: FocusEffect) => {
      this.nextFocusEffect = effect;
    });
  }

  render() {
    this.cursor = 0;
    this.tree = expand(this.screen());
    if (this.focused && this.nextFocusEffect !== this.activeFocusEffect) {
      this.cleanup?.();
      this.activeFocusEffect = this.nextFocusEffect;
      this.cleanup = this.activeFocusEffect?.() || undefined;
    }
  }

  focus() {
    this.focused = true;
    this.render();
  }
  blur() {
    this.cleanup?.();
    this.cleanup = undefined;
    this.activeFocusEffect = undefined;
    this.focused = false;
  }
  async settle() {
    for (let pass = 0; pass < 8; pass += 1) await Promise.resolve();
    this.render();
  }
}

function isNode(value: unknown): value is Node {
  return !!value && typeof value === "object" && "props" in value;
}
function expand(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(expand);
  if (!isNode(value)) return value;
  if (typeof value.type === "function") return expand(value.type(value.props));
  let children = value.props.children;
  if (value.type === "FlatList") {
    const data = value.props.data as unknown[];
    const renderItem = value.props.renderItem as (arg: {
      item: unknown;
      index: number;
    }) => unknown;
    children = [
      value.props.ListHeaderComponent,
      data.length
        ? data.map((item, index) => renderItem({ item, index }))
        : value.props.ListEmptyComponent,
    ];
  }
  return { ...value, props: { ...value.props, children: expand(children) } };
}
function nodes(value: unknown): Node[] {
  if (Array.isArray(value)) return value.flatMap(nodes);
  return isNode(value) ? [value, ...nodes(value.props.children)] : [];
}
function textOf(value: unknown): string {
  if (Array.isArray(value)) return value.map(textOf).join(" ");
  if (typeof value === "string" || typeof value === "number")
    return String(value);
  return isNode(value) ? textOf(value.props.children) : "";
}
function styleOf(node: Node): Record<string, unknown> {
  const style =
    typeof node.props.style === "function"
      ? node.props.style({ pressed: false })
      : node.props.style;
  return Object.assign({}, ...(Array.isArray(style) ? style : [style]));
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}
function entry(
  id: string,
  completedAt = "2026-09-11T20:00:00.000Z",
): WorkoutHistoryEntry {
  return {
    id,
    workoutId: "push",
    workoutTitle: `Training ${id}`,
    completedAt,
    exercises: [
      {
        exerciseId: "bench",
        name: "Bardzo długa nazwa ćwiczenia — wyciskanie na ławce z hantlami",
        sets: [
          {
            setNumber: 1,
            reps: 123,
            weightKg: 2000.25,
            repsGain: 100,
            weightGainKg: 1000.25,
            repsPersonalBest: true,
            weightPersonalBest: true,
          },
        ],
      },
    ],
  };
}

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
  mocks.language = "de";
  mocks.reduceMotion = false;
  mocks.dataGeneration = 0;
  mocks.params = { exerciseId: "bench", name: "Brustpresse" };
  mocks.loadWorkoutHistory.mockResolvedValue([entry("latest")]);
  mocks.loadSettings.mockResolvedValue({ weightUnit: "kg" });
});
afterEach(() => {
  for (const host of hosts.splice(0)) host.blur();
  vi.unstubAllGlobals();
});

describe.each([
  ["training history", TrainingHistoryScreen],
  ["exercise history", ExerciseHistoryScreen],
] as const)("%s focus refresh safety", (_name, screen) => {
  it("loads entries and settings together on focus", async () => {
    const host = new HistoryHost(screen);
    host.focus();
    await host.settle();
    expect(mocks.loadWorkoutHistory).toHaveBeenCalledOnce();
    expect(mocks.loadSettings).toHaveBeenCalledOnce();
    expect(textOf(host.tree)).toContain("2000.25 kg");
    expect(host.stateWrites).toBe(2);
  });

  it("does not set either state when storage resolves after blur", async () => {
    const history = deferred<WorkoutHistoryEntry[]>();
    const settings = deferred<{ weightUnit: string }>();
    mocks.loadWorkoutHistory.mockReturnValueOnce(history.promise);
    mocks.loadSettings.mockReturnValueOnce(settings.promise);
    const host = new HistoryHost(screen);
    host.focus();
    host.blur();
    history.resolve([entry("late")]);
    settings.resolve({ weightUnit: "lbs" });
    await host.settle();
    expect(host.stateWrites).toBe(0);
    expect(textOf(host.tree)).not.toContain("2000.25");
  });

  it("retains the newer focus result when an older request finishes last", async () => {
    const oldHistory = deferred<WorkoutHistoryEntry[]>();
    const oldSettings = deferred<{ weightUnit: string }>();
    mocks.loadWorkoutHistory.mockReturnValueOnce(oldHistory.promise);
    mocks.loadSettings.mockReturnValueOnce(oldSettings.promise);
    const host = new HistoryHost(screen);
    host.focus();
    host.blur();
    host.focus();
    await host.settle();
    const before = textOf(host.tree);
    const writes = host.stateWrites;
    oldHistory.resolve([entry("old", "2020-01-01T00:00:00.000Z")]);
    oldSettings.resolve({ weightUnit: "lbs" });
    await host.settle();
    expect(host.stateWrites).toBe(writes);
    expect(textOf(host.tree)).toBe(before);
    expect(textOf(host.tree)).not.toContain("lbs");
  });

  it("keeps the previous history when a subsequent storage load rejects", async () => {
    const host = new HistoryHost(screen);
    host.focus();
    await host.settle();
    const before = textOf(host.tree);
    const writes = host.stateWrites;
    host.blur();
    mocks.loadWorkoutHistory.mockRejectedValueOnce(
      new Error("storage temporarily unavailable"),
    );
    host.focus();
    await host.settle();
    expect(textOf(host.tree)).toBe(before);
    expect(host.stateWrites).toBe(writes);
  });

  it("clears replaced history before refreshing and keeps it cleared if storage rejects", async () => {
    const host = new HistoryHost(screen);
    host.focus();
    await host.settle();
    expect(textOf(host.tree)).toContain("2000.25 kg");
    host.blur();
    mocks.dataGeneration += 1;
    const refresh = deferred<WorkoutHistoryEntry[]>();
    mocks.loadWorkoutHistory.mockReturnValueOnce(refresh.promise);
    host.focus();
    host.render();
    expect(textOf(host.tree)).not.toContain("2000.25 kg");
    refresh.reject(new Error("storage temporarily unavailable"));
    await host.settle();
    expect(textOf(host.tree)).not.toContain("2000.25 kg");
  });

  it.each(["resolve", "reject"] as const)(
    "discards history replaced during a refresh when the old read later %ss",
    async (outcome) => {
      const host = new HistoryHost(screen);
      host.focus();
      await host.settle();
      host.blur();
      const refresh = deferred<WorkoutHistoryEntry[]>();
      mocks.loadWorkoutHistory.mockReturnValueOnce(refresh.promise);
      host.focus();
      mocks.dataGeneration += 1;
      if (outcome === "resolve") refresh.resolve([entry("stale")]);
      else refresh.reject(new Error("storage temporarily unavailable"));
      await host.settle();
      expect(textOf(host.tree)).not.toContain("2000.25 kg");

      host.blur();
      const restored = entry("restored");
      restored.exercises[0].sets[0].weightKg = 75;
      mocks.loadWorkoutHistory.mockResolvedValueOnce([restored]);
      host.focus();
      await host.settle();
      expect(textOf(host.tree)).toContain("75 kg");
    },
  );
});

describe("history render and interaction regressions", () => {
  it.each(["de", "en", "pl"] as const)(
    "renders pure Cardio history and opens its typed progress in %s",
    async (language) => {
      mocks.language = language;
      const cardio = entry("cardio");
      cardio.durationSeconds = 1800;
      cardio.exercises = [
        {
          exerciseId: "run",
          name: "Laufband",
          kind: "cardio",
          cardio: { durationSeconds: 1200, distanceKm: 2.4, inclinePercent: 5 },
          sets: [],
        },
      ];
      mocks.loadWorkoutHistory.mockResolvedValue([cardio]);
      const host = new HistoryHost(TrainingHistoryScreen);
      host.focus();
      await host.settle();
      const text = textOf(host.tree);
      expect(text).toContain("20:00 min");
      expect(text).toContain(language === "en" ? "2.4 km" : "2,4 km");
      expect(text).toContain("5 %");
      expect(text).not.toContain("kg");
      expect(text).not.toContain("PR");
      expect(
        nodes(host.tree).filter((node) => node.type === "Svg"),
      ).toHaveLength(0);
      nodes(host.tree)
        .find((node) => node.type === "Pressable")!
        .props.onPress?.();
      expect(mocks.router.push).toHaveBeenCalledWith({
        pathname: "/exercise-history",
        params: { exerciseId: "run", name: "Laufband", kind: "cardio" },
      });
    },
  );

  it("keeps mixed strength sets and Cardio measurements separate", async () => {
    const mixed = entry("mixed");
    mixed.exercises.push({
      exerciseId: "run",
      name: "Laufband",
      kind: "cardio",
      cardio: { durationSeconds: 900 },
      sets: [],
    });
    mocks.loadWorkoutHistory.mockResolvedValue([mixed]);
    const host = new HistoryHost(TrainingHistoryScreen);
    host.focus();
    await host.settle();
    const text = textOf(host.tree);
    expect(text).toContain("1 Satz");
    expect(text).toContain("15:00 min");
    expect(text).toContain("2000.25 kg");
    expect(
      nodes(host.tree).filter(
        (node) => node.props.testID === "history-exercise-sparkline",
      ),
    ).toHaveLength(1);
  });

  it.each(["de", "en", "pl"] as const)(
    "shows Cardio recent sessions without a weight chart or same-name strength data in %s",
    async (language) => {
      mocks.language = language;
      mocks.params = {
        exerciseId: ["run", "other"],
        name: "Laufband",
        kind: ["cardio", "strength"],
      };
      const current = entry("run");
      current.exercises = [
        {
          exerciseId: "run",
          name: "Laufband",
          kind: "cardio",
          cardio: { durationSeconds: 1200, distanceKm: 2.4, inclinePercent: 5 },
          sets: [],
        },
      ];
      const strength = entry("strength");
      strength.exercises[0].name = "Laufband";
      const skipped = {
        ...current,
        id: "skipped",
        exercises: [
          {
            ...current.exercises[0],
            skipped: true,
            cardio: { durationSeconds: 0 },
          },
        ],
      };
      mocks.loadWorkoutHistory.mockResolvedValue([skipped, current, strength]);
      const host = new HistoryHost(ExerciseHistoryScreen);
      host.focus();
      await host.settle();
      const text = textOf(host.tree);
      expect(text).toContain("20:00 min");
      expect(text).toContain("5 %");
      expect(text).not.toContain("kg");
      expect(text).not.toContain("2000.25");
      expect(
        nodes(host.tree).filter((node) => node.type === "Svg"),
      ).toHaveLength(0);
      expect(
        nodes(host.tree).filter(
          (node) => node.props.testID === "exercise-cardio-values",
        ),
      ).toHaveLength(1);
    },
  );
  it.each([true, false])(
    "honors Reduce Motion for populated history (%s)",
    async (reduceMotion) => {
      mocks.reduceMotion = reduceMotion;
      const host = new HistoryHost(TrainingHistoryScreen);
      host.focus();
      await host.settle();
      const animated = nodes(host.tree).filter(
        (node) => node.type === "AnimatedView",
      );
      expect(animated.length).toBeGreaterThanOrEqual(2);
      for (const node of animated) {
        expect(node.props.entering === undefined).toBe(reduceMotion);
      }
    },
  );

  it("does not animate an empty history with Reduce Motion enabled", async () => {
    mocks.reduceMotion = true;
    mocks.loadWorkoutHistory.mockResolvedValue([]);
    const host = new HistoryHost(TrainingHistoryScreen);
    host.focus();
    await host.settle();
    const animated = nodes(host.tree).filter(
      (node) => node.type === "AnimatedView",
    );
    expect(animated).toHaveLength(1);
    expect(animated[0].props.entering).toBeUndefined();
  });

  it("loads exercise history from a link with repeated query parameters", async () => {
    mocks.params = {
      exerciseId: ["bench", "other"],
      name: ["Brustpresse", "other"],
    };
    const host = new HistoryHost(ExerciseHistoryScreen);
    host.focus();
    await host.settle();
    expect(textOf(host.tree)).toContain("2000.25 kg");
    expect(textOf(host.tree)).toContain("Brustpresse");
    expect(textOf(host.tree)).not.toContain("other");
    expect(host.stateWrites).toBe(2);
  });

  it.each(["de", "en", "pl"] as const)(
    "keeps long exercise links accessible and achievements wrapping in %s",
    async (language) => {
      mocks.language = language;
      const host = new HistoryHost(TrainingHistoryScreen);
      host.focus();
      await host.settle();
      const link = nodes(host.tree).find((node) => node.type === "Pressable")!;
      expect(link.props.accessibilityRole).toBe("button");
      expect(link.props.accessibilityLabel).toContain(
        entry("latest").exercises[0].name,
      );
      expect(styleOf(link).minHeight).toBeGreaterThanOrEqual(44);
      const nameContainer = nodes(link.props.children).find(
        (node) => node.type === "View",
      )!;
      expect(styleOf(nameContainer)).toMatchObject({ flex: 1, minWidth: 0 });
      expect(
        nodes(nameContainer)
          .filter((node) => node.type === "Text")
          .every((node) => node.props.numberOfLines === undefined),
      ).toBe(true);
      link.props.onPress?.();
      expect(mocks.tap).toHaveBeenCalledOnce();
      expect(mocks.router.push).toHaveBeenCalledWith({
        pathname: "/exercise-history",
        params: {
          exerciseId: "bench",
          name: entry("latest").exercises[0].name,
        },
      });
      const achievements = nodes(host.tree).find(
        (node) => node.props.testID === "history-set-achievements",
      )!;
      expect(styleOf(achievements)).toMatchObject({
        flexWrap: "wrap",
        justifyContent: "flex-end",
        maxWidth: "100%",
      });
      expect(textOf(achievements)).toContain("+1000.25 kg");
      const gainBadge = nodes(achievements).find(
        (node) => node.type === "View" && textOf(node).trim() === "+1000.25 kg",
      )!;
      // A wrapped group alone does not constrain its longest child. At 320px
      // with large text, the gain must shrink within the remaining value column.
      expect(styleOf(gainBadge)).toMatchObject({
        maxWidth: "100%",
        flexShrink: 1,
      });
      const gainText = nodes(gainBadge).find((node) => node.type === "Text")!;
      expect(styleOf(gainText).flexShrink).toBe(1);
      expect(gainText.props.numberOfLines).toBeUndefined();
    },
  );

  it.each(["de", "en", "pl"] as const)(
    "wraps session dates/counts and keeps long values right aligned in %s",
    async (language) => {
      mocks.language = language;
      const host = new HistoryHost(ExerciseHistoryScreen);
      host.focus();
      await host.settle();
      const dateRow = nodes(host.tree).find(
        (node) =>
          node.type === "View" &&
          styleOf(node).flexWrap === "wrap" &&
          textOf(node).includes(entry("latest").completedAt),
      )!;
      const dateContainer = nodes(dateRow.props.children).find(
        (node) => node.type === "View",
      )!;
      expect(styleOf(dateContainer)).toMatchObject({
        flexGrow: 1,
        flexShrink: 1,
      });
      expect(Number(styleOf(dateContainer).flexBasis)).toBeGreaterThan(0);
      const values = nodes(host.tree).find(
        (node) =>
          node.type === "View" &&
          styleOf(node).alignItems === "flex-end" &&
          textOf(node).includes("2000.25 kg"),
      )!;
      expect(styleOf(values)).toMatchObject({ flex: 1, minWidth: 0 });
      const texts = nodes(values).filter((node) => node.type === "Text");
      expect(texts).toHaveLength(2);
      for (const text of texts) {
        expect(styleOf(text).textAlign).toBe("right");
        expect(text.props.numberOfLines).toBeUndefined();
      }
    },
  );

  it("invalidates the old exercise request when route parameters change while focused", async () => {
    const oldHistory = deferred<WorkoutHistoryEntry[]>();
    mocks.loadWorkoutHistory.mockReturnValueOnce(oldHistory.promise);
    const host = new HistoryHost(ExerciseHistoryScreen);
    host.focus();
    const squat = entry("squat", "2026-09-10T20:00:00.000Z");
    squat.exercises[0].exerciseId = "squat";
    squat.exercises[0].name = "Kniebeugen";
    squat.exercises[0].sets[0].weightKg = 75;
    mocks.params = { exerciseId: "squat", name: "Kniebeugen" };
    mocks.loadWorkoutHistory.mockResolvedValueOnce([squat]);
    host.render();
    await host.settle();
    expect(textOf(host.tree)).toContain("75 kg");
    const writes = host.stateWrites;
    oldHistory.resolve([entry("bench")]);
    await host.settle();
    expect(host.stateWrites).toBe(writes);
    expect(textOf(host.tree)).toContain("75 kg");
    expect(textOf(host.tree)).not.toContain("2000.25 kg");
  });
});
