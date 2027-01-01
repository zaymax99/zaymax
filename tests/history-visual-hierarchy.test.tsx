import { createRequire } from "node:module";
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import TrainingHistoryScreen from "../app/training-history";
import ExerciseHistoryScreen from "../app/exercise-history";
import type { WorkoutHistoryEntry } from "../lib/workouts";

type Props = Record<string, unknown> & { children?: React.ReactNode };
const runtime = vi.hoisted(() => ({
  language: "de" as "de" | "en" | "pl",
  fontScale: 1,
  stateCursor: 0,
  data: [] as unknown[],
  nodes: [] as { kind: string; props: Props }[],
}));
const { renderToStaticMarkup } = createRequire(import.meta.url)(
  "react-dom/server",
) as {
  renderToStaticMarkup: (node: React.ReactNode) => string;
};

vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  useState: (initial: unknown) => [
    runtime.stateCursor++ === 0 ? runtime.data : initial,
    vi.fn(),
  ],
}));
vi.mock("react-native", async () => {
  const { createElement } = await import("react");
  const primitive = (kind: string) => (props: Props) => {
    runtime.nodes.push({ kind, props });
    return createElement("div", null, props.children);
  };
  return {
    Text: primitive("Text"),
    View: primitive("View"),
    Pressable: primitive("Pressable"),
    ScrollView: primitive("ScrollView"),
    FlatList: (props: Props) =>
      createElement(
        "div",
        null,
        props.ListHeaderComponent as React.ReactNode,
        ...(props.data as unknown[]).map((item, index) =>
          (props.renderItem as (args: unknown) => React.ReactNode)({
            item,
            index,
          }),
        ),
      ),
    StyleSheet: { hairlineWidth: 0.5 },
    useWindowDimensions: () => ({
      width: 320,
      height: 568,
      fontScale: runtime.fontScale,
    }),
  };
});
vi.mock("expo-router", () => ({
  useFocusEffect: vi.fn(),
  useRouter: () => ({ back: vi.fn(), push: vi.fn() }),
  useLocalSearchParams: () => ({
    exerciseId: "bench",
    name: "Long exercise name / długa nazwa ćwiczenia",
  }),
}));
vi.mock("react-native-reanimated", async () => ({
  default: { View: (await import("react-native")).View },
  FadeIn: { duration: () => undefined },
  FadeInDown: { delay: () => ({ duration: () => undefined }) },
}));
vi.mock("react-native-svg", async () => {
  const { createElement } = await import("react");
  const primitive = (kind: string) => (props: Props) => {
    runtime.nodes.push({ kind, props });
    return createElement("span", null, props.children);
  };
  return {
    default: primitive("Svg"),
    Circle: primitive("Circle"),
    Line: primitive("Line"),
    Polyline: primitive("Polyline"),
  };
});
// The per-exercise sparkline is recorded separately so chart dot counts below
// only describe the screens' main charts.
vi.mock("@/components/exercise-sparkline", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("../components/exercise-sparkline")
  >()),
  ExerciseSparkline: (props: Props) => {
    runtime.nodes.push({ kind: "Sparkline", props });
    return null;
  },
}));
vi.mock("@/components/glass-material", () => ({ GlassMaterial: () => null }));
vi.mock("@/components/gold-accent", () => ({ GoldAccent: () => null }));
vi.mock("@/components/ui/icon-symbol", () => ({ IconSymbol: () => null }));
vi.mock("@/components/glass-button", async () => ({
  GlassButton: (await import("react-native")).Pressable,
}));
vi.mock("@/components/screen-container", async () => ({
  ScreenContainer: (await import("react-native")).View,
}));
vi.mock(
  "@/constants/zaymax-design",
  async () => import("../constants/zaymax-design"),
);
vi.mock("@/lib/workout-history", async () => import("../lib/workout-history"));
vi.mock(
  "@/lib/workout-duration",
  async () => import("../lib/workout-duration"),
);
vi.mock("@/lib/workouts", () => ({
  getWorkoutDataGeneration: () => 0,
  loadWorkoutHistory: vi.fn(),
  loadSettings: vi.fn(),
  formatDateTime: (date: string) => date,
  displayWeight: (weight: number, unit: string) => `${weight} ${unit}`,
}));
vi.mock("@/hooks/use-colors", () => ({
  useColors: () => ({
    foreground: "#F7F7F8",
    muted: "#9B9BA3",
    border: "rgba(255,255,255,0.07)",
  }),
}));
vi.mock("@/lib/haptics", () => ({ hapticTap: vi.fn() }));
vi.mock("@/lib/glass-preferences", () => ({
  useGlassPreferences: () => ({ reduceMotion: true }),
}));
vi.mock("@/lib/i18n", async () => {
  const { polishTranslationFor } = await import("../lib/i18n-pl");
  return {
    usesDecimalComma: (language: string) =>
      language === "de" || language === "pl",
    useLanguage: () => ({
      language: runtime.language,
      locale: { de: "de-DE", en: "en-US", pl: "pl-PL" }[runtime.language],
      t: (de: string, en: string, pl?: string) =>
        runtime.language === "de"
          ? de
          : runtime.language === "en"
            ? en
            : (pl ?? polishTranslationFor(de) ?? en),
    }),
  };
});

const entry: WorkoutHistoryEntry = {
  id: "latest",
  workoutId: "bench",
  workoutTitle: "Langes Training / very long workout / długi trening",
  completedAt: "2026-09-28 22:30",
  durationSeconds: 90060,
  totalVolumeKg: 999999.75,
  improvementCount: 123,
  personalBestCount: 45,
  exercises: [
    {
      exerciseId: "bench",
      name: "Bench",
      sets: [{ setNumber: 1, reps: 123, weightKg: 2000.25 }],
    },
  ],
};
const session = (index: number, volumeKg = 0) => ({
  id: `session-${index}`,
  completedAt: `2026-09-${String(28 - index).padStart(2, "0")} 22:30`,
  exercise: {
    exerciseId: "bench",
    name: "Bench",
    sets: [{ setNumber: 1, reps: index + 1, weightKg: volumeKg ? 25 : 0 }],
  },
  volumeKg,
  maxWeightKg: volumeKg ? 25 : 0,
  maxReps: index + 1,
});
function render(screen: React.ComponentType, data: unknown[]) {
  runtime.stateCursor = 0;
  runtime.nodes = [];
  runtime.data = data;
  return renderToStaticMarkup(React.createElement(screen));
}
const byId = (id: string) =>
  runtime.nodes.filter((node) => node.props.testID === id);
const style = (props: Props) => props.style as Record<string, unknown>;

beforeEach(() => {
  runtime.language = "de";
  runtime.fontScale = 1;
  vi.stubGlobal("React", React);
});
afterEach(() => vi.unstubAllGlobals());

describe("history hierarchy at 320px", () => {
  it.each(["de", "en", "pl"] as const)(
    "keeps every summary group readable and unboxed with large %s text",
    (language) => {
      runtime.language = language;
      runtime.fontScale = 3;
      const html = render(TrainingHistoryScreen, [entry]);
      expect(html).toContain(entry.workoutTitle);
      expect(html).toContain(entry.completedAt);
      expect(html).toContain("999999.75 kg");
      expect(html).toContain("123");
      expect(html).toContain("45");
      expect(html).toContain("PR");
      expect(style(byId("history-session-header")[0].props).flexWrap).toBe(
        "wrap",
      );
      expect(style(byId("history-session-details")[0].props).flexWrap).toBe(
        "wrap",
      );
      expect(byId("history-detail-item")).toHaveLength(4);
      for (const { props } of [
        ...byId("history-detail-item"),
        ...byId("history-overview-metric"),
      ]) {
        expect(style(props)).toMatchObject({
          flexGrow: 1,
          minWidth: 0,
          maxWidth: "100%",
        });
        expect(style(props).borderWidth).toBeUndefined();
        expect(style(props).height).toBeUndefined();
        expect(Number(style(props).flexBasis)).toBeGreaterThan(280);
      }
      for (const node of runtime.nodes.filter((node) => node.kind === "Text")) {
        expect(node.props.numberOfLines).toBeUndefined();
        expect(node.props.allowFontScaling).not.toBe(false);
      }
    },
  );

  it.each(["de", "en", "pl"] as const)(
    "lets exercise metrics stack and dates grow with large %s text",
    (language) => {
      runtime.language = language;
      runtime.fontScale = 2;
      const html = render(ExerciseHistoryScreen, [session(0, 999999.75)]);
      expect(html).toContain("999999.75 kg");
      expect(byId("exercise-overview-metric")).toHaveLength(4);
      for (const { props } of byId("exercise-overview-metric")) {
        expect(style(props)).toMatchObject({
          flexGrow: 1,
          minWidth: 0,
          maxWidth: "100%",
        });
        expect(style(props).borderWidth).toBeUndefined();
        expect(style(props).height).toBeUndefined();
        expect(2 * Number(style(props).flexBasis) + 8).toBeGreaterThan(280);
      }
      const date = byId("exercise-session-date")[0];
      expect(style(date.props)).toMatchObject({
        fontSize: 18,
        fontWeight: "600",
      });
      expect(date.props.numberOfLines).toBeUndefined();
    },
  );
});

describe("history chart focus and units", () => {
  it.each([TrainingHistoryScreen, ExerciseHistoryScreen])(
    "keeps older points quieter than the latest point",
    (screen) => {
      render(
        screen,
        screen === TrainingHistoryScreen
          ? [entry, { ...entry, id: "older", totalVolumeKg: 12 }]
          : [session(0, 30), session(1, 12)],
      );
      const dots = runtime.nodes.filter((node) => node.kind === "Circle");
      expect(dots).toHaveLength(2);
      expect(Number(dots[0].props.fillOpacity)).toBeLessThan(
        Number(dots[1].props.fillOpacity),
      );
      expect(dots[1].props.fill).toBe("#F7F7F8");
      expect(Number(dots[0].props.r)).toBeLessThan(Number(dots[1].props.r));
    },
  );

  it("uses repetitions for the latest eight unweighted sessions even if an older session has volume", () => {
    runtime.language = "en";
    const html = render(ExerciseHistoryScreen, [
      ...Array.from({ length: 8 }, (_, index) => session(index)),
      session(8, 250),
    ]);
    expect(html).toContain("Repetitions");
    expect(html).not.toContain("Training volume");
    expect(runtime.nodes.filter((node) => node.kind === "Circle")).toHaveLength(
      8,
    );
    const line = runtime.nodes.find((node) => node.kind === "Polyline")!;
    const y = String(line.props.points)
      .split(" ")
      .map((point) => Number(point.split(",")[1]));
    expect(new Set(y).size).toBe(8);
  });
});

describe("per-exercise progress sparkline", () => {
  const benchEntry = (id: string, weights: number[]): WorkoutHistoryEntry => ({
    ...entry,
    id,
    exercises: [
      {
        exerciseId: "bench",
        name: "Bench",
        sets: weights.map((weightKg, index) => ({
          setNumber: index + 1,
          reps: 8,
          weightKg,
        })),
      },
    ],
  });
  const sparklines = () =>
    runtime.nodes.filter((node) => node.kind === "Sparkline");

  it.each([
    ["de", "Von 40 kg auf 50 kg"],
    ["en", "From 40 kg to 50 kg"],
    ["pl", "Z 40 kg na 50 kg"],
  ] as const)(
    "shows each session's top-set curve up to that day in %s",
    (language, label) => {
      runtime.language = language;
      const html = render(TrainingHistoryScreen, [
        benchEntry("new", [45, 50]),
        benchEntry("mid", [42.5]),
        benchEntry("old", [40, 35]),
      ]);
      const [latest, middle, oldest] = sparklines();
      expect(latest.props.values).toEqual([40, 42.5, 50]);
      expect(latest.props.accessibilityLabel).toBe(label);
      expect(html).toContain(label);
      expect(middle.props.values).toEqual([40, 42.5]);
      expect(oldest.props.values).toEqual([40]);
      const link = runtime.nodes.find(
        (node) =>
          node.kind === "Pressable" &&
          String(node.props.accessibilityLabel).includes("Bench"),
      )!;
      expect(link.props.accessibilityValue).toEqual({ text: label });
    },
  );

  it("omits the curve for unweighted exercises", () => {
    render(TrainingHistoryScreen, [benchEntry("new", [0])]);
    expect(sparklines()).toHaveLength(0);
  });

  it("summarizes the working weight on the exercise screen", () => {
    runtime.language = "en";
    const html = render(ExerciseHistoryScreen, [
      session(0, 30),
      session(1, 12),
    ]);
    // Fixture sessions carry 25 kg top sets in both sessions.
    expect(html).toContain("Steady at 25 kg");
    expect(sparklines()[0].props.values).toEqual([25, 25]);
  });
});

describe.each(["de", "en", "pl"] as const)(
  "%s chart session counts",
  (language) => {
    const captions = {
      de: [
        "Noch keine Einheit",
        "Die letzte Einheit",
        "Die letzten 2 Einheiten",
        "Die letzten 3 Einheiten",
        "Die letzten 4 Einheiten",
        "Die letzten 5 Einheiten",
        "Die letzten 6 Einheiten",
        "Die letzten 7 Einheiten",
        "Die letzten 8 Einheiten",
      ],
      en: [
        "No sessions yet",
        "Last session",
        "Last 2 sessions",
        "Last 3 sessions",
        "Last 4 sessions",
        "Last 5 sessions",
        "Last 6 sessions",
        "Last 7 sessions",
        "Last 8 sessions",
      ],
      pl: [
        "Brak jednostek",
        "Ostatnia jednostka",
        "Ostatnie 2 jednostki",
        "Ostatnie 3 jednostki",
        "Ostatnie 4 jednostki",
        "Ostatnich 5 jednostek",
        "Ostatnich 6 jednostek",
        "Ostatnich 7 jednostek",
        "Ostatnich 8 jednostek",
      ],
    };
    const order = {
      de: " · älteste bis neueste",
      en: " · oldest to newest",
      pl: " · od najstarszej do najnowszej",
    };

    it.each([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])(
      "labels %i sessions using the visible chart window",
      (count) => {
        runtime.language = language;
        render(
          ExerciseHistoryScreen,
          Array.from({ length: count }, (_, index) => session(index)),
        );
        const visibleCount = Math.min(8, count);
        expect(byId("exercise-chart-caption")[0].props.children).toBe(
          captions[language][visibleCount] +
            (visibleCount > 1 ? order[language] : ""),
        );
        expect(
          runtime.nodes.filter((node) => node.kind === "Circle"),
        ).toHaveLength(visibleCount);
      },
    );
  },
);
