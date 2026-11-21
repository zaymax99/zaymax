import { readFileSync } from "node:fs";
import path from "node:path";
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { WebsiteShimmer } from "../components/website-shimmer";

const runtime = vi.hoisted(() => ({
  width: 80,
  reduceMotion: false,
  focused: true,
  platform: "ios",
  appState: "active",
  progress: { value: 0 as unknown },
  effects: [] as (() => void | (() => void))[],
  appListener: undefined as undefined | ((state: string) => void),
  removeAppListener: vi.fn(),
  setWidth: vi.fn(),
  cancel: vi.fn(),
}));

vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  useState: () => [runtime.width, runtime.setWidth],
  useEffect: (effect: () => void | (() => void)) =>
    runtime.effects.push(effect),
}));

vi.mock("react-native", () => ({
  Text: "Text",
  View: "View",
  StyleSheet: { create: (styles: unknown) => styles, absoluteFill: {} },
  Platform: {
    get OS() {
      return runtime.platform;
    },
  },
  AppState: {
    get currentState() {
      return runtime.appState;
    },
    addEventListener: (_event: string, listener: (state: string) => void) => {
      runtime.appListener = listener;
      return { remove: runtime.removeAppListener };
    },
  },
}));

vi.mock("@react-navigation/native", () => ({
  useIsFocused: () => runtime.focused,
}));
vi.mock("@/lib/glass-preferences", () => ({
  useGlassPreferences: () => ({ reduceMotion: runtime.reduceMotion }),
}));
vi.mock(
  "@/constants/zaymax-design",
  async () => import("../constants/zaymax-design"),
);
vi.mock("react-native-reanimated", () => ({
  default: { View: "AnimatedView", Text: "AnimatedText" },
  cancelAnimation: runtime.cancel,
  Easing: { linear: "linear" },
  useSharedValue: () => runtime.progress,
  useAnimatedStyle: (factory: () => unknown) => factory(),
  withTiming: (value: number, config: unknown) => ({
    type: "timing",
    value,
    config,
  }),
  withDelay: (delay: number, animation: unknown) => ({
    type: "delay",
    delay,
    animation,
  }),
  withSequence: (...animations: unknown[]) => ({
    type: "sequence",
    animations,
  }),
  withRepeat: (animation: unknown, count: number, reverse: boolean) => ({
    type: "repeat",
    animation,
    count,
    reverse,
  }),
}));

const source = readFileSync(
  path.join(process.cwd(), "components/website-shimmer.tsx"),
  "utf8",
);

function mount(animate = true) {
  const tree = WebsiteShimmer({ animate });
  const cleanup = runtime.effects[0]();
  return { tree, cleanup };
}

beforeEach(() => {
  vi.clearAllMocks();
  // Vitest's default JSX transform is classic; Metro uses the automatic runtime.
  vi.stubGlobal("React", React);
  runtime.width = 80;
  runtime.reduceMotion = false;
  runtime.focused = true;
  runtime.platform = "ios";
  runtime.appState = "active";
  runtime.progress.value = 0;
  runtime.effects = [];
  runtime.appListener = undefined;
});
afterEach(() => vi.unstubAllGlobals());

describe("website letter shimmer", () => {
  it("runs a one-second forward sweep and a half-second gap on Reanimated", () => {
    mount();
    expect(runtime.progress.value).toEqual({
      type: "repeat",
      count: -1,
      reverse: false,
      animation: {
        type: "sequence",
        animations: [
          {
            type: "timing",
            value: 1,
            config: { duration: 1000, easing: "linear" },
          },
          {
            type: "delay",
            delay: 500,
            animation: { type: "timing", value: 0, config: { duration: 0 } },
          },
        ],
      },
    });
    expect(source).not.toMatch(/setInterval|setTimeout|runOnJS/);
  });

  it.each([
    "reduced motion",
    "inactive tab",
    "unmeasured text",
    "background",
    "disabled",
  ])("keeps the static accent text for %s", (reason) => {
    if (reason === "reduced motion") runtime.reduceMotion = true;
    if (reason === "inactive tab") runtime.focused = false;
    if (reason === "unmeasured text") runtime.width = 0;
    if (reason === "background") runtime.appState = "background";
    const { tree } = mount(reason !== "disabled");
    expect(runtime.progress.value).toBe(0);
    const baseText = tree.props.children[0];
    expect(baseText.props.children).toBe("zaymax.net");
    // Former gold now resolves to the single gold Fokus accent.
    expect(baseText.props.style.color).toBe("#E8C46C");
  });

  it("cancels in the background, resumes in the foreground, and cleans up", () => {
    const { cleanup } = mount();
    runtime.appListener!("inactive");
    expect(runtime.progress.value).toBe(0);
    runtime.appListener!("active");
    expect(runtime.progress.value).toMatchObject({ type: "repeat" });
    expect(runtime.cancel).toHaveBeenCalledTimes(3);
    cleanup?.();
    expect(runtime.removeAppListener).toHaveBeenCalledOnce();
    expect(runtime.cancel).toHaveBeenCalledTimes(4);
    expect(runtime.progress.value).toBe(0);
  });

  it("also pauses for a hidden browser document and removes its listener", () => {
    runtime.platform = "web";
    let onVisibilityChange: (() => void) | undefined;
    const page = {
      visibilityState: "hidden",
      addEventListener: vi.fn((_type: string, listener: () => void) => {
        onVisibilityChange = listener;
      }),
      removeEventListener: vi.fn(),
    };
    vi.stubGlobal("document", page);
    const { cleanup } = mount();
    expect(runtime.progress.value).toBe(0);
    page.visibilityState = "visible";
    onVisibilityChange!();
    expect(runtime.progress.value).toMatchObject({ type: "repeat" });
    page.visibilityState = "hidden";
    onVisibilityChange!();
    expect(runtime.progress.value).toBe(0);
    cleanup?.();
    expect(page.removeEventListener).toHaveBeenCalledWith(
      "visibilitychange",
      onVisibilityChange,
    );
  });

  it("measures actual text width and exposes the website only once to accessibility", () => {
    const { tree } = mount();
    const baseText = tree.props.children[0];
    const decoration = tree.props.children[1];
    expect(baseText.props.testID).toBe("home-website-watermark");
    baseText.props.onLayout({ nativeEvent: { layout: { width: 123.5 } } });
    expect(runtime.setWidth).toHaveBeenCalledWith(123.5);
    expect(decoration.props.accessibilityElementsHidden).toBe(true);
    expect(decoration.props["aria-hidden"]).toBe(true);
    expect(decoration.props.importantForAccessibility).toBe(
      "no-hide-descendants",
    );
    expect(tree.props.pointerEvents).toBe("none");
    expect(tree.props.style.maxWidth).toBe("100%");
    expect(source).not.toContain("backgroundColor:");
    expect(source).not.toContain("allowFontScaling={false}");
  });

  it("keeps highlighted glyphs stationary while every clipping band moves left to right", () => {
    const { tree } = mount();
    const bands = tree.props.children[1].props.children;
    for (const value of [0, 0.5, 1]) {
      runtime.progress.value = value;
      for (const band of bands) {
        const rendered = band.type(band.props);
        expect(rendered.props.children.props["aria-hidden"]).toBe(true);
        const width = rendered.props.style[1].width;
        const x = rendered.props.style[2].transform[0].translateX;
        const counterX =
          rendered.props.children.props.style[3].transform[0].translateX;
        expect(x + counterX).toBeCloseTo(0, 8);
        if (value === 0) expect(x + width).toBeLessThanOrEqual(0);
        if (value === 1) expect(x).toBeGreaterThanOrEqual(runtime.width);
        if (value === 0.5)
          expect(x + width / 2).toBeCloseTo(runtime.width / 2, 8);
      }
    }
  });
});
