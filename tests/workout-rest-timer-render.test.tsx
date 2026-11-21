import { createRequire } from "node:module";
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { WorkoutRestTimer } from "../components/workout-rest-timer";

const { renderToStaticMarkup } = createRequire(import.meta.url)(
  "react-dom/server",
) as {
  renderToStaticMarkup: (node: React.ReactNode) => string;
};
type Props = Record<string, unknown> & { children?: React.ReactNode };
const runtime = vi.hoisted(() => ({
  language: "de" as "de" | "en" | "pl",
  nodes: [] as { kind: string; props: Props; style: Record<string, unknown> }[],
}));
function flatten(style: unknown): Record<string, unknown> {
  if (typeof style === "function") return flatten(style({ pressed: false }));
  if (Array.isArray(style)) return Object.assign({}, ...style.map(flatten));
  return style && typeof style === "object"
    ? (style as Record<string, unknown>)
    : {};
}
vi.mock("@/components/motion-presets", () => ({
  easeOut: () => undefined,
  slideIn: () => undefined,
  softFadeIn: () => undefined,
  popIn: () => undefined,
  useValueTick: () => ({}),
  usePop: () => ({}),
}));
vi.mock("react-native", async () => {
  const { createElement } = await import("react");
  const native = (kind: string, tag: string) => (props: Props) => {
    runtime.nodes.push({ kind, props, style: flatten(props.style) });
    return createElement(
      tag,
      {
        role: props.accessibilityRole,
        "aria-label": props.accessibilityLabel,
        "aria-disabled": (props.accessibilityState as { disabled?: boolean })
          ?.disabled,
        "data-testid": props.testID,
      },
      props.children,
    );
  };
  return {
    Text: native("Text", "span"),
    View: native("View", "div"),
    Pressable: native("Pressable", "button"),
    StyleSheet: { hairlineWidth: 0.5, create: (styles: unknown) => styles },
  };
});
vi.mock("react-native-reanimated", async () => {
  const { View } = await import("react-native");
  return {
    default: { View },
    Easing: { linear: "linear" },
    useSharedValue: (value: unknown) => ({ value }),
    useAnimatedStyle: () => ({}),
    withRepeat: (value: unknown) => value,
    withSequence: (...values: unknown[]) => values[values.length - 1],
    withTiming: (value: unknown) => value,
  };
});
vi.mock("@/components/liquid-glass-surface", async () => ({
  LiquidGlassSurface: (await import("react-native")).View,
}));
vi.mock("@/components/motion-pressable", async () => ({
  MotionPressable: (await import("react-native")).Pressable,
}));
vi.mock("@/components/gold-accent", () => ({ GoldAccent: () => null }));
vi.mock("@/lib/glass-preferences", () => ({
  useGlassPreferences: () => ({ reduceMotion: true }),
}));
vi.mock("@/components/ui/icon-symbol", () => ({ IconSymbol: () => null }));
vi.mock(
  "@/constants/zaymax-design",
  async () => import("../constants/zaymax-design"),
);
vi.mock("@/hooks/use-colors", () => ({
  useColors: () => ({ foreground: "#fff", muted: "#888" }),
}));
vi.mock("@/lib/i18n", () => ({
  useLanguage: () => ({
    t: (de: string, en: string, pl?: string) =>
      runtime.language === "de"
        ? de
        : runtime.language === "pl"
          ? (pl ?? en)
          : en,
  }),
}));
const actions = { onToggle: vi.fn(), onReset: vi.fn(), onExtend: vi.fn() };

beforeEach(() => {
  vi.stubGlobal("React", React);
  runtime.nodes = [];
  runtime.language = "de";
  vi.clearAllMocks();
});
afterEach(() => vi.unstubAllGlobals());

describe("compact accessible +30 second rest control", () => {
  it.each([
    ["de", "Pause um 30 Sekunden verlängern"],
    ["en", "Extend rest by 30 seconds"],
    ["pl", "Przedłuż przerwę o 30 sekund"],
  ] as const)(
    "renders a localized accessible extension in %s",
    (language, label) => {
      runtime.language = language;
      const markup = renderToStaticMarkup(
        <WorkoutRestTimer time="01:30" running disabled={false} {...actions} />,
      );
      expect(markup).toContain(label);
      expect(markup).toContain("+30 s");
      const buttons = runtime.nodes.filter((node) => node.kind === "Pressable");
      expect(buttons).toHaveLength(3);
      for (const button of buttons) {
        expect(button.style.width).toBeGreaterThanOrEqual(44);
        expect(button.style.height).toBeGreaterThanOrEqual(44);
        expect(button.props.accessibilityRole).toBe("button");
      }
      const extend = buttons.find(
        (node) => node.props.testID === "rest-timer-add-30",
      )!;
      expect(extend.props.accessibilityHint).toBeTruthy();
      (extend.props.onPress as () => void)();
      expect(actions.onExtend).toHaveBeenCalledOnce();
      expect(actions.onToggle).not.toHaveBeenCalled();
      expect(actions.onReset).not.toHaveBeenCalled();
    },
  );

  it.each([
    { disabled: true, extendDisabled: false },
    { disabled: false, extendDisabled: true },
  ])(
    "disables extension for busy workouts or the duration cap: %j",
    (props) => {
      renderToStaticMarkup(
        <WorkoutRestTimer
          time="10:00"
          running={false}
          {...props}
          {...actions}
        />,
      );
      const extend = runtime.nodes.find(
        (node) => node.props.testID === "rest-timer-add-30",
      )!;
      expect(extend.props.disabled).toBe(true);
      expect(extend.props.accessibilityState).toEqual({ disabled: true });
      expect(extend.style.opacity).toBe(0.4);
    },
  );

  it("fits all three 44px controls and the countdown in a 320px viewport with a wrap fallback", () => {
    renderToStaticMarkup(
      <WorkoutRestTimer time="10:00" running disabled={false} {...actions} />,
    );
    const surface = runtime.nodes.find((node) => node.style.maxWidth === 500)!;
    const readout = runtime.nodes.find((node) => node.style.flexBasis === 104)!;
    const controls = runtime.nodes.find(
      (node) => node.style.gap === 6 && node.style.flexShrink === 0,
    )!;
    const buttons = runtime.nodes.filter((node) => node.kind === "Pressable");
    const requiredWidth =
      2 * 20 +
      2 * Number(surface.style.paddingHorizontal) +
      Number(readout.style.minWidth) +
      Number(surface.style.gap) +
      buttons.reduce((width, node) => width + Number(node.style.width), 0) +
      2 * Number(controls.style.gap);
    expect(requiredWidth).toBeLessThanOrEqual(320);
    expect(surface.style.flexWrap).toBe("wrap");
    expect(readout.style.flexShrink).toBe(0);
    const time = runtime.nodes.find((node) => node.props.children === "10:00")!;
    expect(time.props.maxFontSizeMultiplier).toBe(1.4);
    expect(time.style.fontVariant).toContain("tabular-nums");
    // The tiny pill respects text scaling without making neighboring targets shrink.
    const extend = runtime.nodes.find(
      (node) => node.props.children === "+30 s",
    )!;
    expect(extend.props.maxFontSizeMultiplier).toBe(1.25);
  });
});
