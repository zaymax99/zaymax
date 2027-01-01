import { createRequire } from "node:module";
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import HomeScreen from "../app/(tabs)/index";
import { ZAYMAX_DESIGN } from "../constants/zaymax-design";
import type { Workout } from "../lib/workouts";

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
    Modal: primitive("div"),
    Platform: { OS: "web" },
    ActionSheetIOS: { showActionSheetWithOptions: vi.fn() },
    ScrollView: primitive("div"),
    Text: primitive("span"),
    View: primitive("div"),
    Pressable: primitive("button"),
    StyleSheet: {
      hairlineWidth: 0.5,
      absoluteFill: {},
      create: <T,>(styles: T) => styles,
    },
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
vi.mock("@/components/glass-button", async () => ({
  GlassButton: (await import("react-native")).Pressable,
}));
vi.mock("@/components/motion-pressable", async () => ({
  MotionPressable: (await import("react-native")).Pressable,
}));
vi.mock("@/components/screen-container", async () => ({
  ScreenContainer: (await import("react-native")).View,
}));
vi.mock("@/components/ui/icon-symbol", () => ({ IconSymbol: () => null }));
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
function renderExpanded(
  workouts: Workout[],
  activeId: string | null,
  expandedId: string,
) {
  runtime.seeds = new Map([
    [0, workouts],
    [1, activeId],
    [2, expandedId],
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
  it("renders glass header buttons as real buttons with a 44pt minimum", async () => {
    const { readFileSync } = await import("node:fs");
    const source = readFileSync(
      `${process.cwd()}/components/glass-button.tsx`,
      "utf8",
    );
    expect(source).toContain('accessibilityRole="button"');
    expect(source).toMatch(/minWidth: 44,\s*minHeight: 44,/);
  });

  it.each([
    [
      "de",
      "Heute",
      "Historie",
      "Historie öffnen",
      "Einstellungen öffnen",
      "Neues Workout",
    ],
    ["en", "Today", "History", "Open history", "Open settings", "New workout"],
    [
      "pl",
      "Dzisiaj",
      "Historia",
      "Otwórz historię",
      "Otwórz ustawienia",
      "Nowy trening",
    ],
  ] as const)(
    "keeps the calm %s header, history link and new-workout row readable and directly actionable",
    (language, today, history, historyLabel, settingsLabel, newWorkout) => {
      runtime.language = language;
      const html = render([selected]);
      for (const label of [today, history, newWorkout])
        expect(html).toContain(label);

      // Exactly one header button: settings, on a 44pt glass surface.
      // (GlassButton supplies role="button"; see glass-button source check.)
      const settings = runtime.nodes.find(
        (node) => node.props.accessibilityLabel === settingsLabel,
      )!;
      expect(settings.props.surfaceStyle).toMatchObject({
        width: 44,
        height: 44,
      });
      (settings.props.onPress as () => void)();
      expect(runtime.push).toHaveBeenLastCalledWith("/settings");

      const historyLink = find("home-history-link");
      expect(historyLink.props.accessibilityRole).toBe("button");
      expect(historyLink.props.accessibilityLabel).toBe(historyLabel);
      press("home-history-link");
      expect(runtime.push).toHaveBeenLastCalledWith("/training-history");

      const create = find("home-new-workout");
      expect(create.props.accessibilityRole).toBe("button");
      expect(Number(create.style.minHeight)).toBeGreaterThanOrEqual(44);
      press("home-new-workout");
      expect(runtime.push).toHaveBeenLastCalledWith({
        pathname: "/workout/[id]",
        params: { id: "new" },
      });

      // The focus card never truncates; only compact plan rows clip to a line.
      expect(find("home-training-title").props.numberOfLines).toBeUndefined();
      expect(find("home-training-summary").props.numberOfLines).toBeUndefined();
      expect(find("home-greeting").props.numberOfLines).toBeUndefined();
    },
  );

  it("keeps the small history text link at a 44pt touch target", () => {
    render([selected]);
    const historyLink = find("home-history-link");
    // The visible label is a caption (lineHeight 18); the tappable area must
    // still reach 44pt through minHeight and/or hitSlop.
    const slop = Number(historyLink.props.hitSlop ?? 0);
    const height = Number(
      historyLink.style.minHeight ??
        historyLink.style.height ??
        ZAYMAX_DESIGN.typography.caption.lineHeight,
    );
    expect(height + 2 * slop).toBeGreaterThanOrEqual(44);
  });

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

  it("keeps one gold main action and compact plan rows with a separate action menu", () => {
    render([selected, active], active.id);
    const primary = find("home-primary-action");
    expect(primary.style.backgroundColor).toBe(ZAYMAX_DESIGN.colors.action);
    expect(ZAYMAX_DESIGN.colors.action).toBe(ZAYMAX_DESIGN.colors.accent);
    // Dark text on the gold fill.
    const primaryText = runtime.nodes.find(
      (node) =>
        node.style.color === ZAYMAX_DESIGN.colors.onAction &&
        node.props.children === "Training fortsetzen",
    );
    expect(primaryText).toBeDefined();
    const brightActions = runtime.nodes.filter(
      (node) =>
        node.props.accessibilityRole === "button" &&
        node.style.backgroundColor === ZAYMAX_DESIGN.colors.action,
    );
    expect(brightActions).toHaveLength(1);
    expect(find("home-plan-list")).toBeDefined();
    for (const workout of [selected, active]) {
      const action = find(`workout-start-${workout.id}`);
      expect(action.style.backgroundColor).not.toBe(
        ZAYMAX_DESIGN.colors.action,
      );
      expect(Number(action.style.minHeight)).toBeGreaterThanOrEqual(44);
      expect(action.style.minWidth).toBe(0);
      expect(action.style.height).toBeUndefined();
      const options = find(`workout-options-${workout.id}`);
      expect(options.props.accessibilityRole).toBe("button");
      expect(options.props.accessibilityState).toEqual({ expanded: false });
      expect(Number(options.style.width)).toBeGreaterThanOrEqual(44);
      expect(Number(options.style.minHeight)).toBeGreaterThanOrEqual(44);
      // Row actions stay hidden until the options toggle is used.
      expect(
        runtime.nodes.some(
          (node) => node.props.testID === `workout-actions-${workout.id}`,
        ),
      ).toBe(false);
    }
    expect(find("home-training-title").props.numberOfLines).toBeUndefined();
    expect(find("home-training-card").style.height).toBeUndefined();
    press(`workout-start-${active.id}`);
    expect(runtime.push).toHaveBeenCalledWith({
      pathname: "/workout/active/[id]",
      params: { id: active.id },
    });
    const labels = runtime.nodes.map((node) => node.props.accessibilityLabel);
    expect(labels).toContain("Historie öffnen");
    expect(labels).toContain("Einstellungen öffnen");
    expect(labels).toContain("Neues Workout erstellen");

    for (const workout of [selected, active]) {
      renderExpanded([selected, active], active.id, workout.id);
      expect(
        find(`workout-options-${workout.id}`).props.accessibilityState,
      ).toEqual({ expanded: true });
      const strip = find(`workout-actions-${workout.id}`);
      expect(strip.style).toMatchObject({ flexDirection: "column" });
      expect(
        runtime.nodes.some(
          (node) =>
            node.props.transparent === true &&
            node.props.animationType === "none",
        ),
      ).toBe(true);
      expect(find(`duplicate-workout-${workout.id}`).props.onPress).toBeTypeOf(
        "function",
      );
      const stripLabels = runtime.nodes.map(
        (node) => node.props.accessibilityLabel,
      );
      expect(stripLabels).toContain(`Workout bearbeiten: ${workout.title}`);
      expect(stripLabels).toContain(`Workout duplizieren: ${workout.title}`);
      expect(stripLabels).toContain("Workout schützen");
      expect(stripLabels).toContain("Workout löschen");
      const rowActions = runtime.nodes.filter(
        (node) =>
          node.props.accessibilityRole === "button" &&
          [
            `Workout bearbeiten: ${workout.title}`,
            `Workout duplizieren: ${workout.title}`,
            "Workout schützen",
            "Workout löschen",
          ].includes(String(node.props.accessibilityLabel)),
      );
      expect(rowActions).toHaveLength(4);
      for (const rowAction of rowActions)
        expect(Number(rowAction.style.minHeight)).toBeGreaterThanOrEqual(44);
    }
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
