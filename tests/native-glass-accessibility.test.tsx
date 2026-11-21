import { createRequire } from "node:module";
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GlassMaterial } from "../components/glass-material";
import {
  GlassControlGroup,
  LiquidGlassSurface,
} from "../components/liquid-glass-surface";
import { ZAYMAX_DESIGN } from "../constants/zaymax-design";

type Props = Record<string, unknown> & { children?: React.ReactNode };
const runtime = vi.hoisted(() => ({
  nativeAvailable: true,
  preferences: {
    reduceTransparency: false,
    highContrast: false,
    reduceMotion: false,
  },
  nodes: [] as { type: string; props: Props }[],
}));
const require = createRequire(import.meta.url);
const { renderToStaticMarkup } = require("react-dom/server") as {
  renderToStaticMarkup: (node: React.ReactNode) => string;
};

vi.mock("react-native", async () => {
  const { createElement } = await import("react");
  return {
    Platform: { OS: "ios" },
    StyleSheet: {
      absoluteFill: {},
      absoluteFillObject: {},
      hairlineWidth: 0.5,
      create: (value: unknown) => value,
    },
    View: (props: Props) => {
      runtime.nodes.push({ type: "View", props });
      return createElement("div", null, props.children);
    },
  };
});
vi.mock("expo", () => ({ requireOptionalNativeModule: vi.fn(() => null) }));
vi.mock("expo-blur", async () => {
  const { createElement } = await import("react");
  return {
    BlurView: (props: Props) => {
      runtime.nodes.push({ type: "BlurView", props });
      return createElement("div", null);
    },
  };
});
vi.mock("@/lib/liquid-glass", async () => {
  const { createElement } = await import("react");
  const GlassView = (props: Props) => {
    runtime.nodes.push({ type: "NativeGlassView", props });
    return createElement("div", null, props.children);
  };
  return {
    loadSupportedGlass: () => ({
      GlassContainer: (props: Props) => {
        runtime.nodes.push({ type: "NativeContainer", props });
        return createElement("div", null, props.children);
      },
      get GlassView() {
        return runtime.nativeAvailable ? GlassView : undefined;
      },
    }),
  };
});
vi.mock("@/lib/glass-preferences", () => ({
  useGlassPreferences: () => runtime.preferences,
}));
vi.mock("@/components/glass-reflection", () => ({
  GlassReflection: (props: Props) => {
    runtime.nodes.push({ type: "GlassReflection", props });
    return null;
  },
}));
vi.mock(
  "@/constants/zaymax-design",
  async () => import("../constants/zaymax-design"),
);

function renderBoth() {
  renderToStaticMarkup(
    React.createElement(
      React.Fragment,
      null,
      React.createElement(GlassMaterial),
      React.createElement(
        LiquidGlassSurface,
        { isInteractive: true },
        "Readable content",
      ),
    ),
  );
}
const named = (type: string) =>
  runtime.nodes.filter((node) => node.type === type);
function flatten(style: unknown): Record<string, unknown> {
  if (Array.isArray(style)) return Object.assign({}, ...style.map(flatten));
  return style && typeof style === "object"
    ? (style as Record<string, unknown>)
    : {};
}
beforeEach(() => {
  runtime.nodes.length = 0;
  runtime.nativeAvailable = true;
  runtime.preferences = {
    reduceTransparency: false,
    highContrast: false,
    reduceMotion: false,
  };
  vi.stubGlobal("React", React);
});
afterEach(() => vi.unstubAllGlobals());

describe("native glass and flat surface accessibility", () => {
  it("groups adjacent native controls without adding a second glass surface", () => {
    renderToStaticMarkup(
      React.createElement(GlassControlGroup, { testID: "toolbar" }, "Controls"),
    );
    expect(named("NativeContainer")).toHaveLength(1);
    expect(named("NativeContainer")[0].props).toMatchObject({
      spacing: 4,
      testID: "toolbar",
    });
    expect(named("NativeGlassView")).toHaveLength(0);
    expect(named("BlurView")).toHaveLength(0);
  });

  it.each(["reduceTransparency", "highContrast"] as const)(
    "keeps grouped controls visible without native effects for %s",
    (preference) => {
      runtime.preferences[preference] = true;
      const html = renderToStaticMarkup(
        React.createElement(GlassControlGroup, null, "Controls"),
      );
      expect(named("NativeContainer")).toHaveLength(0);
      expect(html).toContain("Controls");
    },
  );

  it("keeps the grouped toolbar available in old binaries", () => {
    runtime.nativeAvailable = false;
    const html = renderToStaticMarkup(
      React.createElement(GlassControlGroup, null, "Controls"),
    );
    expect(named("NativeContainer")).toHaveLength(0);
    expect(html).toContain("Controls");
  });

  it("renders content cards as flat opaque fills with a raised-card step", () => {
    renderToStaticMarkup(React.createElement(GlassMaterial));
    renderToStaticMarkup(React.createElement(GlassMaterial, { raised: true }));
    expect(named("GlassReflection")).toHaveLength(0);
    expect(named("BlurView")).toHaveLength(0);
    const fills = named("View").map((node) => flatten(node.props.style));
    expect(fills).toHaveLength(2);
    expect(fills[0].backgroundColor).toBe(ZAYMAX_DESIGN.colors.surface);
    expect(fills[1].backgroundColor).toBe(ZAYMAX_DESIGN.colors.surfaceRaised);
    for (const fill of fills)
      expect(String(fill.backgroundColor)).toMatch(/^#[\da-f]{6}$/i);
    for (const node of named("View"))
      expect(node.props.pointerEvents).toBe("none");
  });
  it("keeps content cards flat and control surfaces on Apple's dark regular glass", () => {
    renderBoth();
    expect(named("BlurView")).toHaveLength(0);
    expect(named("GlassReflection")).toHaveLength(0);
    expect(named("NativeGlassView")).toHaveLength(1);
    expect(named("NativeGlassView")[0].props).toMatchObject({
      glassEffectStyle: "regular",
      colorScheme: "dark",
      isInteractive: true,
    });
  });

  it.each(["reduceTransparency", "highContrast"] as const)(
    "uses opaque readable surfaces without blur or reflection when %s is enabled",
    (preference) => {
      runtime.preferences[preference] = true;
      renderBoth();
      expect(named("BlurView")).toHaveLength(0);
      expect(named("NativeGlassView")).toHaveLength(0);
      expect(named("GlassReflection")).toHaveLength(0);
      expect(
        named("View").some((node) =>
          /^#[\da-f]{6}$/i.test(
            String(flatten(node.props.style).backgroundColor),
          ),
        ),
      ).toBe(true);
    },
  );

  it("keeps visible high-contrast outlines for both cards and controls", () => {
    runtime.preferences.highContrast = true;
    renderBoth();
    expect(
      named("View").filter(
        (node) => flatten(node.props.style).borderColor === "#8E8E93",
      ),
    ).toHaveLength(2);
  });

  it("disables native interactive bounce when Reduce Motion is enabled", () => {
    runtime.preferences.reduceMotion = true;
    renderBoth();
    expect(named("NativeGlassView")[0].props.isInteractive).toBe(false);
  });

  it("falls back to frosted glass when the native glass view is unavailable", () => {
    runtime.nativeAvailable = false;
    const html = renderToStaticMarkup(
      React.createElement(
        LiquidGlassSurface,
        { isInteractive: true },
        "Readable content",
      ),
    );
    expect(html).toContain("Readable content");
    expect(named("NativeGlassView")).toHaveLength(0);
    // Older iOS, Android and web get a frosted material for floating controls.
    expect(named("BlurView")).toHaveLength(1);
    expect(named("GlassReflection")).toHaveLength(0);
    const fallback = named("View").find(
      (node) => node.props.importantForAccessibility === "no-hide-descendants",
    );
    expect(fallback?.props.pointerEvents).toBe("none");
    expect(fallback?.props.accessibilityElementsHidden).toBe(true);
    expect(flatten(fallback?.props.style).backgroundColor).toBe("transparent");
    expect(flatten(fallback?.props.style).borderColor).toBe(
      ZAYMAX_DESIGN.colors.border,
    );
  });

  it("keeps the control fallback opaque when Reduce Transparency is on", () => {
    runtime.nativeAvailable = false;
    runtime.preferences.reduceTransparency = true;
    renderToStaticMarkup(
      React.createElement(LiquidGlassSurface, null, "Readable content"),
    );
    expect(named("BlurView")).toHaveLength(0);
    const fallback = named("View").find(
      (node) => node.props.importantForAccessibility === "no-hide-descendants",
    );
    expect(flatten(fallback?.props.style).backgroundColor).toBe("#222225");
  });
});
