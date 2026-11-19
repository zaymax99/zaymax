import { createRequire } from "node:module";
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import HomeScreen from "../app/(tabs)/index";
import { ZAYMAX_DESIGN } from "../constants/zaymax-design";
import type { Workout } from "../lib/workouts";

vi.mock("@/lib/app-alert", async () => ({
  Alert: (await import("react-native")).Alert,
}));

const { renderToStaticMarkup } = createRequire(import.meta.url)(
  "react-dom/server",
) as { renderToStaticMarkup: (node: React.ReactNode) => string };

type NativeProps = Record<string, unknown> & { children?: React.ReactNode };
type NativeNode = { props: NativeProps; style: Record<string, unknown> };
const runtime = vi.hoisted(() => ({
  width: 320,
  fontScale: 1.5,
  language: "de" as "de" | "en" | "pl",
  stateIndex: 0,
  seeds: new Map<number, unknown>(),
  nodes: [] as NativeNode[],
  push: vi.fn(),
}));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useState: <T,>(initial: T | (() => T)) => {
      const index = runtime.stateIndex++;
      return actual.useState(
        runtime.seeds.has(index) ? (runtime.seeds.get(index) as T) : initial,
      );
    },
  };
});
vi.mock("react-native", async () => {
  const { createElement } = await import("react");
  const primitive = (tag: string) => (props: NativeProps) => {
    runtime.nodes.push({ props, style: flattenStyle(props.style) });
    return createElement(tag, { "data-testid": props.testID }, props.children);
  };
  return {
    Alert: { alert: vi.fn() },
    ScrollView: primitive("div"),
    Text: primitive("span"),
    View: primitive("div"),
    Pressable: primitive("button"),
    useWindowDimensions: () => ({
      width: runtime.width,
      fontScale: runtime.fontScale,
    }),
  };
});
vi.mock("expo-router", () => ({
  useFocusEffect: vi.fn(),
  useRouter: () => ({ push: runtime.push }),
}));
vi.mock("react-native-reanimated", async () => {
  const { View } = await import("react-native");
  return { default: { View } };
});
vi.mock("@/components/motion-pressable", async () => ({
  MotionPressable: (await import("react-native")).Pressable,
}));
vi.mock("@/components/glass-button", async () => ({
  GlassButton: (await import("react-native")).Pressable,
}));
vi.mock("@/components/liquid-glass-surface", async () => ({
  GlassControlGroup: (await import("react-native")).View,
}));
vi.mock("@/components/screen-container", async () => ({
  ScreenContainer: (await import("react-native")).View,
}));
vi.mock("@/components/glass-material", () => ({ GlassMaterial: () => null }));
vi.mock("@/components/ui/icon-symbol", () => ({ IconSymbol: () => null }));
vi.mock("@/components/zaymax-wordmark", () => ({ ZaymaxWordmark: () => null }));
vi.mock("@/components/app-icon-picker", () => ({ AppIconPicker: () => null }));
vi.mock("@/components/website-shimmer", () => ({ WebsiteShimmer: () => null }));
vi.mock("@/components/training-streak", () => ({ TrainingStreak: () => null }));
vi.mock(
  "@/constants/zaymax-design",
  async () => import("../constants/zaymax-design"),
);
vi.mock(
  "@/lib/workout-card-summary",
  async () => import("../lib/workout-card-summary"),
);
vi.mock("@/lib/workouts", () => ({ getWorkoutDataGeneration: () => 0 }));
vi.mock("@/lib/i18n", async () => {
  const { polishTranslationFor } = await import("../lib/i18n-pl");
  return {
    useLanguage: () => ({
      language: runtime.language,
      t: (de: string, en: string, pl?: string) =>
        runtime.language === "de"
          ? de
          : runtime.language === "en"
            ? en
            : (pl ?? polishTranslationFor(de) ?? en),
    }),
  };
});
vi.mock("@/lib/glass-preferences", () => ({
  useGlassPreferences: () => ({ reduceMotion: true }),
}));
vi.mock("@/hooks/use-colors", () => ({
  useColors: () => ({
    foreground: "#F7F7F8",
    primary: "#F7F7F8",
    background: "#070707",
    muted: "#9B9BA3",
    border: "rgba(255,255,255,0.07)",
    error: "#F06B72",
  }),
}));
vi.mock("@/hooks/use-current-hour", () => ({ useCurrentHour: () => 9 }));
vi.mock("@/lib/haptics", () => ({
  hapticAction: vi.fn(),
  hapticSelection: vi.fn(),
  hapticTap: vi.fn(),
  hapticWarning: vi.fn(),
}));

function flattenStyle(value: unknown): Record<string, unknown> {
  if (typeof value === "function")
    return flattenStyle(value({ pressed: false }));
  if (Array.isArray(value))
    return Object.assign({}, ...value.map(flattenStyle));
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : {};
}

const plan = (id: string, title: string): Workout => ({
  id,
  title,
  createdAt: "2026-09-28T10:00:00Z",
  updatedAt: "2026-09-28T10:00:00Z",
  exercises: [
    {
      id: `${id}-exercise`,
      name: "Squat",
      sets: 4,
      reps: 8,
      repsPerSet: [8, 8, 8, 8],
      weightsPerSetKg: [40, 40, 40, 40],
    },
  ],
});
const selected = plan(
  "selected",
  "Kraft & Beweglichkeit – mein langer Trainingsplan",
);
const active = plan("active", "Ganzkörpertraining für einen langen Arbeitstag");

function render(workouts: Workout[], activeId: string | null = null) {
  runtime.seeds = new Map([
    [0, workouts],
    [1, activeId],
  ] as [number, unknown][]);
  runtime.nodes = [];
  runtime.stateIndex = 0;
  return renderToStaticMarkup(<HomeScreen />);
}
function find(testID: string) {
  const node = runtime.nodes.find((item) => item.props.testID === testID);
  if (!node) throw new Error(`Missing element ${testID}`);
  return node;
}
function press(testID: string) {
  (find(testID).props.onPress as () => void)();
}

beforeEach(() => {
  vi.stubGlobal("React", React);
  runtime.language = "de";
  runtime.width = 320;
  runtime.fontScale = 1.5;
  runtime.push.mockClear();
});
afterEach(() => vi.unstubAllGlobals());

describe("Home visual hierarchy", () => {
  it.each([
    ["de", "Historie", "Tagebuch", "Fortschritt", "Gedanken"],
    ["en", "History", "Journal", "Progress", "Thoughts"],
    ["pl", "Historia", "Dziennik", "Postępy", "Myśli"],
  ] as const)(
    "keeps compact %s shortcuts readable and directly actionable across narrow and larger text layouts",
    (language, history, journal, progress, thoughts) => {
      runtime.language = language;
      for (const [width, fontScale, direction] of [
        [320, 1, "column"],
        [360, 1, "column"],
        [375, 1, "row"],
        [320, 1.5, "column"],
        [320, 2, "column"],
        [393, 1, "row"],
        [393, 1.25, "column"],
        [768, 1.5, "row"],
      ] as const) {
        runtime.width = width;
        runtime.fontScale = fontScale;
        const html = render([selected]);
        for (const label of [history, journal, progress, thoughts])
          expect(html).toContain(label);
        for (const [testID, label, route] of [
          ["home-quick-history", history, "/training-history"],
          ["home-quick-journal", journal, "/(tabs)/reminders"],
        ]) {
          const action = find(testID);
          expect(action.props.accessibilityRole).toBe("button");
          expect(action.props.accessibilityLabel).toBe(label);
          expect(action.style.minHeight).toBeGreaterThanOrEqual(44);
          expect(action.style.minHeight).toBeLessThan(112);
          expect(action.style.height).toBeUndefined();
          expect(action.style.flexDirection).toBe("row");
          press(testID);
          expect(runtime.push).toHaveBeenLastCalledWith(route);
        }
        expect(find("home-quick-actions").style.flexDirection).toBe(direction);
        expect(
          runtime.nodes.every((node) => node.props.numberOfLines === undefined),
        ).toBe(true);
      }
    },
  );

  it.each([
    ["de", "1 Übung · 4 Sätze"],
    ["en", "1 exercise · 4 sets"],
    ["pl", "1 ćwiczenie · 4 serie"],
  ] as const)(
    "headlines the selected workout with a localized summary in %s",
    (language, summary) => {
      runtime.language = language;
      render([selected, active]);
      const title = find("home-training-title");
      expect(title.props.children).toBe(selected.title);
      expect(title.props.accessibilityRole).toBe("header");
      expect(find("home-training-summary").props.children).toBe(summary);
      expect(Number(title.style.fontSize)).toBeGreaterThan(
        Number(find("home-greeting").style.fontSize),
      );
      press("home-primary-action");
      expect(runtime.push).toHaveBeenCalledWith({
        pathname: "/workout/active/[id]",
        params: { id: selected.id },
      });
    },
  );

  it.each(["de", "en", "pl"] as const)(
    "keeps the active workout title and resume action in agreement in %s",
    (language) => {
      runtime.language = language;
      const html = render([selected, active], active.id);
      expect(find("home-training-title").props.children).toBe(active.title);
      expect(html).toContain(
        {
          de: "Training läuft",
          en: "Workout in progress",
          pl: "Trening w toku",
        }[language],
      );
      press("home-primary-action");
      expect(runtime.push).toHaveBeenCalledWith({
        pathname: "/workout/active/[id]",
        params: { id: active.id },
      });
      expect(runtime.push).toHaveBeenCalledTimes(1);
    },
  );

  it("keeps one bright main action and direct secondary library actions with room to wrap", () => {
    render([selected, active], active.id);
    expect(find("home-primary-action").style.backgroundColor).toBe(
      ZAYMAX_DESIGN.colors.action,
    );
    const brightActions = runtime.nodes.filter(
      (node) =>
        node.props.accessibilityRole === "button" &&
        node.style.backgroundColor === ZAYMAX_DESIGN.colors.action,
    );
    expect(brightActions).toHaveLength(1);
    for (const workout of [selected, active]) {
      const action = find(`workout-start-${workout.id}`);
      expect(action.style.backgroundColor).not.toBe(
        ZAYMAX_DESIGN.colors.action,
      );
      expect(Number(action.style.minHeight)).toBeGreaterThanOrEqual(44);
      expect(action.style.minWidth).toBe(0);
      expect(action.style.height).toBeUndefined();
      expect(find(`duplicate-workout-${workout.id}`).props.onPress).toBeTypeOf(
        "function",
      );
    }
    expect(find("home-training-title").props.numberOfLines).toBeUndefined();
    expect(find("home-training-card").style.height).toBeUndefined();
    expect(find("home-quick-actions").style.flexDirection).toBe("column");
    press(`workout-start-${active.id}`);
    expect(runtime.push).toHaveBeenCalledWith({
      pathname: "/workout/active/[id]",
      params: { id: active.id },
    });
    const labels = runtime.nodes.map((node) => node.props.accessibilityLabel);
    expect(labels).toContain("Workout schützen");
    expect(labels).toContain("Workout löschen");
    expect(labels).toContain("Historie öffnen");
    expect(labels).toContain("Einstellungen öffnen");
    expect(labels).toContain("Neues Workout erstellen");
  });

  it.each(["de", "en", "pl"] as const)(
    "retains a useful empty state and direct create action in %s",
    (language) => {
      runtime.language = language;
      render([]);
      expect(find("home-training-title").props.children).toBe(
        {
          de: "Bereit fürs Training?",
          en: "Ready to train?",
          pl: "Gotowy na trening?",
        }[language],
      );
      expect(find("home-training-summary").props.children).toBeTruthy();
      press("home-primary-action");
      expect(runtime.push).toHaveBeenCalledWith({
        pathname: "/workout/[id]",
        params: { id: "new" },
      });
    },
  );
});
