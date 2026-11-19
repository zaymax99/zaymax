import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TrainingStreakCard } from "../components/training-streak-card";
import type { TrainingStreak } from "../lib/training-streaks";

const runtime = vi.hoisted(() => ({
  language: "de",
  expanded: false,
  width: 393,
  fontScale: 1,
}));
vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  useState: () => [
    runtime.expanded,
    (value: (current: boolean) => boolean) => {
      runtime.expanded = value(runtime.expanded);
    },
  ],
}));
vi.mock("@/components/ui/icon-symbol", () => ({ IconSymbol: "IconSymbol" }));
vi.mock("react-native", () => ({
  View: "View",
  Text: "Text",
  useWindowDimensions: () => ({
    width: runtime.width,
    fontScale: runtime.fontScale,
  }),
}));
vi.mock("@/components/glass-material", () => ({
  GlassMaterial: "GlassMaterial",
}));
vi.mock("@/components/motion-pressable", () => ({
  MotionPressable: "MotionPressable",
}));
vi.mock(
  "@/constants/zaymax-design",
  async () => import("../constants/zaymax-design"),
);
vi.mock("@/hooks/use-colors", () => ({
  useColors: () => ({ foreground: "#fff", muted: "#aaa", border: "#222" }),
}));
vi.mock("@/lib/i18n", () => ({
  useLanguage: () => ({
    locale:
      runtime.language === "de"
        ? "de-DE"
        : runtime.language === "en"
          ? "en-US"
          : "pl-PL",
    t: (de: string, en: string, pl: string) =>
      runtime.language === "de" ? de : runtime.language === "en" ? en : pl,
  }),
}));

type Props = {
  children?: React.ReactNode;
  style?: Record<string, unknown>;
  accessibilityRole?: string;
  accessibilityState?: { expanded?: boolean };
  onPress?: () => void;
  numberOfLines?: number;
  testID?: string;
};
function nodes(value: React.ReactNode): React.ReactElement<Props>[] {
  return React.Children.toArray(value).flatMap((child) =>
    React.isValidElement<Props>(child)
      ? [child, ...nodes(child.props.children)]
      : [],
  );
}
const base: TrainingStreak = {
  current: 3,
  best: 8,
  today: "pending",
  startedOn: "2026-09-21",
  plannedDays: ["monday"],
  creditedDates: [],
  lastMissedDate: null,
  nextTrainingDate: "2026-09-25",
};
beforeEach(() => {
  runtime.expanded = false;
  runtime.width = 393;
  runtime.fontScale = 1;
  vi.stubGlobal("React", React);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("training streak card", () => {
  it.each([
    ["de", "Serie · 3", "Beste Serie", "Heute noch offen · bis Mitternacht"],
    ["en", "Streak · 3", "Best streak", "Due today · until midnight"],
    ["pl", "Seria · 3", "Najlepsza seria", "Dziś do zrobienia · do północy"],
  ])(
    "keeps compact values, flame and status visible while large %s text can wrap",
    (language, current, best, status) => {
      runtime.language = language;
      runtime.width = 320;
      for (const fontScale of [1, 1.5, 2]) {
        runtime.fontScale = fontScale;
        const elements = nodes(
          TrainingStreakCard({ streak: base, compact: true }),
        );
        expect(elements.some((node) => node.props.children === current)).toBe(
          true,
        );
        expect(elements.some((node) => node.props.children === "🔥")).toBe(
          true,
        );
        expect(
          elements.some(
            (node) =>
              React.Children.toArray(node.props.children).join("") ===
              `${best} · 8`,
          ),
        ).toBe(true);
        const statusNode = elements.find(
          (node) => node.props.testID === "training-streak-compact-status",
        )!;
        expect(statusNode.props.children).toBe(status);
        expect(statusNode.props.style?.width).toBe(
          fontScale > 1 ? "100%" : undefined,
        );
        expect(
          elements.every((node) => node.props.numberOfLines === undefined),
        ).toBe(true);
        expect(
          elements.every((node) => node.props.style?.height === undefined),
        ).toBe(true);
        const expander = elements.find(
          (node) => node.props.accessibilityState?.expanded === false,
        )!;
        expect(expander.props.style).toMatchObject({
          minHeight: 44,
          minWidth: 44,
          flexShrink: 0,
        });
      }
    },
  );

  it("keeps the detailed card's spacing, metrics and rules independent of the compact layout", () => {
    runtime.language = "de";
    runtime.width = 320;
    runtime.fontScale = 2;
    const elements = nodes(TrainingStreakCard({ streak: base }));
    expect(elements[0].props.style?.padding).toBe(18);
    expect(
      elements.filter((node) => node.props.style?.fontSize === 30),
    ).toHaveLength(2);
    expect(
      elements.some(
        (node) => node.props.testID === "training-streak-compact-summary",
      ),
    ).toBe(false);
    expect(
      elements.some((node) => node.props.testID === "training-streak-next-day"),
    ).toBe(true);
    expect(
      elements.some(
        (node) => node.props.children === "Heute noch offen · bis Mitternacht",
      ),
    ).toBe(true);
  });

  it.each([
    ["de", "Nächster Trainingstag: Freitag, 25. Sept."],
    ["en", "Next training day: Friday, Sep 25"],
    ["pl", "Następny dzień treningowy: piątek, 25 wrz"],
  ])(
    "shows a local weekday and date in %s only when expanded",
    (language, text) => {
      runtime.language = language;
      const collapsed = nodes(
        TrainingStreakCard({ streak: base, compact: true }),
      );
      expect(collapsed.some((node) => node.props.children === text)).toBe(
        false,
      );
      runtime.expanded = true;
      const expanded = nodes(
        TrainingStreakCard({ streak: base, compact: true }),
      );
      expect(expanded.some((node) => node.props.children === text)).toBe(true);
    },
  );
  it("explains when no next training day is scheduled", () => {
    runtime.language = "de";
    expect(
      nodes(
        TrainingStreakCard({ streak: { ...base, nextTrainingDate: null } }),
      ).some(
        (node) => node.props.children === "Kein weiterer Trainingstag geplant",
      ),
    ).toBe(true);
  });
  it("keeps compact statistics small and expands its rules with an accessible 44px control", () => {
    runtime.language = "de";
    const choose = vi.fn();
    let elements = nodes(
      TrainingStreakCard({ streak: base, compact: true, onChooseDays: choose }),
    );
    expect(elements.some((node) => node.props.children === "Serie · 3")).toBe(
      true,
    );
    expect(elements.some((node) => node.props.style?.fontSize === 30)).toBe(
      false,
    );
    expect(
      elements.some(
        (node) =>
          typeof node.props.children === "string" &&
          node.props.children.includes("mindestens einem"),
      ),
    ).toBe(false);
    const toggle = elements.find(
      (node) => node.props.accessibilityState?.expanded === false,
    )!;
    expect(toggle.props.style?.minHeight).toBe(44);
    toggle.props.onPress!();
    elements = nodes(
      TrainingStreakCard({ streak: base, compact: true, onChooseDays: choose }),
    );
    expect(
      elements.some((node) => node.props.accessibilityState?.expanded === true),
    ).toBe(true);
    expect(
      elements.some(
        (node) =>
          typeof node.props.children === "string" &&
          node.props.children.includes("mindestens einem"),
      ),
    ).toBe(true);
    elements.find((node) => node.props.onPress === choose)!.props.onPress!();
    expect(choose).toHaveBeenCalledOnce();
  });
  it.each([
    ["de", "Deine Trainingsserie", "Heute noch offen · bis Mitternacht"],
    ["en", "Your training streak", "Due today · until midnight"],
    ["pl", "Twoja seria treningów", "Dziś do zrobienia · do północy"],
  ])(
    "renders current/best and the same rule in %s without truncating labels",
    (language, title, status) => {
      runtime.language = language;
      const elements = nodes(TrainingStreakCard({ streak: base }));
      const labels = elements
        .filter((node) => node.type === "Text")
        .map((node) => node.props.children);
      expect(labels).toContain(title);
      expect(labels).toContain(status);
      expect(labels).toContain(3);
      expect(labels).toContain(8);
      expect(labels).not.toContain(undefined);
      expect(
        elements.every((node) => node.props.numberOfLines === undefined),
      ).toBe(true);
      expect(
        elements.some((node) => node.props.style?.flexWrap === "wrap"),
      ).toBe(true);
    },
  );
  it("provides one accessible 44px action for selecting days when requested", () => {
    const choose = vi.fn();
    const action = nodes(
      TrainingStreakCard({ streak: base, onChooseDays: choose }),
    ).find((node) => node.props.accessibilityRole === "button")!;
    expect(action.props.style?.minHeight).toBeGreaterThanOrEqual(44);
    action.props.onPress!();
    expect(choose).toHaveBeenCalledOnce();
  });
  it.each([
    [
      { ...base, startedOn: null },
      "Wähle deine Trainingstage und starte deine Serie.",
    ],
    [{ ...base, today: "completed" }, "Heute geschafft"],
    [{ ...base, today: "unplanned" }, "Heute kein geplanter Trainingstag"],
  ] as [TrainingStreak, string][])(
    "explains empty, completed and rest-day states",
    (streak, expected) => {
      runtime.language = "de";
      expect(
        nodes(TrainingStreakCard({ streak })).some(
          (node) => node.props.children === expected,
        ),
      ).toBe(true);
    },
  );
});
