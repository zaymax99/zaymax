import { createRequire } from "node:module";
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GlassReflection } from "../components/glass-reflection";
import { ZAYMAX_DESIGN } from "../constants/zaymax-design";

const require = createRequire(import.meta.url);
const normalizeColor = require("@react-native/normalize-colors") as (
  color: string,
) => number | null;
const { renderToStaticMarkup } = require("react-dom/server") as {
  renderToStaticMarkup: (node: React.ReactNode) => string;
};

type GradientProps = {
  id?: string;
  children?: React.ReactElement[];
};
// Load the installed implementation at runtime. Its upstream source has React
// type errors unrelated to this app, so do not add it to the app's TS graph.
const nativeExtractorPath =
  "../node_modules/react-native-svg/src/lib/extract/extractGradient.ts";
const { default: extractGradient } = (await import(nativeExtractorPath)) as {
  default: (
    props: GradientProps,
    parent: null,
  ) => { gradient: number[] } | null;
};
const runtime = vi.hoisted(() => ({
  gradients: [] as GradientProps[],
  views: [] as Record<string, unknown>[],
}));

vi.mock("react-native", async () => {
  const { createElement } = await import("react");
  const { createRequire } = await import("node:module");
  const normalize = createRequire(`${process.cwd()}/package.json`)(
    "@react-native/normalize-colors",
  ) as (color: string) => number | null;
  return {
    View: (props: Record<string, unknown> & { children?: React.ReactNode }) => {
      runtime.views.push(props);
      return createElement("div", null, props.children);
    },
    StyleSheet: { create: (value: unknown) => value },
    // The installed RN color normalizer and the same RGBA -> ARGB conversion
    // used by native processColor, without importing RN's Flow/native runtime.
    processColor: (color: string) => {
      const rgba = normalize(color);
      return rgba === null ? undefined : ((rgba << 24) | (rgba >>> 8)) >>> 0;
    },
  };
});
vi.mock("react-native-svg", async () => {
  const { createElement } = await import("react");
  return {
    default: "svg",
    Defs: "defs",
    Rect: "rect",
    Stop: "stop",
    RadialGradient: (props: GradientProps) => {
      runtime.gradients.push(props);
      return createElement("radialGradient", props);
    },
  };
});
vi.mock(
  "@/constants/zaymax-design",
  async () => import("../constants/zaymax-design"),
);

function nativeAlphas(props: GradientProps) {
  const gradient = extractGradient(props, null)!.gradient;
  return gradient
    .filter((_value, index) => index % 2 === 1)
    .map((color) => (color >>> 24) / 255);
}
function stops(props: GradientProps) {
  return React.Children.toArray(props.children) as React.ReactElement<
    Record<string, unknown>
  >[];
}
function renderReflection() {
  renderToStaticMarkup(React.createElement(GlassReflection));
  expect(runtime.gradients).toHaveLength(1);
  return runtime.gradients[0];
}

beforeEach(() => {
  runtime.gradients.length = 0;
  runtime.views.length = 0;
  vi.stubGlobal("React", React);
});
afterEach(() => vi.unstubAllGlobals());

describe("native glass reflection alpha parity", () => {
  it.each([
    -1,
    NaN,
    3,
    ZAYMAX_DESIGN.glass.contentReflectionOpacity,
    ZAYMAX_DESIGN.glass.raisedReflectionOpacity,
  ])(
    "safely bounds custom reflection opacity %s on native",
    (opacity) => {
      renderToStaticMarkup(React.createElement(GlassReflection, { opacity }));
      const alpha = nativeAlphas(runtime.gradients[0]);
      expect(Math.min(...alpha)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...alpha)).toBeLessThanOrEqual(0.045 + 1 / 255);
      if (opacity > 0 && opacity < ZAYMAX_DESIGN.glass.reflectionOpacity) {
        expect(Math.abs(Math.max(...alpha) - opacity)).toBeLessThanOrEqual(
          1 / 255,
        );
      }
    },
  );
  it("reproduces why rgba-only stops used to become fully white in the native extractor", () => {
    const old = {
      id: "old",
      children: [
        React.createElement("stop", {
          stopColor: "rgba(255,255,255,0.06)",
          offset: "0%",
        }),
      ],
    };
    expect(nativeAlphas(old)).toEqual([1]);
  });

  it("never sends an opaque silver hotspot to the real native gradient extractor", () => {
    // The Fokus tokens retire reflections: the default renders fully clear.
    const gradient = renderReflection();
    const alpha = nativeAlphas(gradient);
    expect(alpha.length).toBeGreaterThanOrEqual(2);
    expect(ZAYMAX_DESIGN.glass.reflectionOpacity).toBe(0);
    expect(Math.max(...alpha)).toBe(0);
    // A caller-supplied highlight is capped by the retired token, too.
    runtime.gradients.length = 0;
    renderToStaticMarkup(
      React.createElement(GlassReflection, { opacity: 0.6 }),
    );
    const custom = nativeAlphas(runtime.gradients[0]);
    expect(Math.max(...custom)).toBeLessThanOrEqual(
      ZAYMAX_DESIGN.glass.reflectionOpacity + 1 / 255,
    );
    expect(custom.at(-1)).toBe(0);
  });

  it("keeps content cards flat and reserves blur for floating controls", () => {
    const { readFileSync } = require("node:fs") as typeof import("node:fs");
    const read = (file: string) =>
      readFileSync(`${process.cwd()}/${file}`, "utf8");
    // Content cards stay flat (Apple keeps glass off the content layer).
    const material = read("components/glass-material.tsx");
    expect(material).not.toContain("GlassReflection");
    expect(material).not.toContain("BlurView");
    // Floating controls use frosted glass without the old hotspot gradient.
    const controls = read("components/liquid-glass-surface.tsx");
    expect(controls).not.toContain("GlassReflection");
    expect(controls).toContain("<BlurView");
  });

  it("uses explicit stop opacity and opaque color so native and browser alpha agree", () => {
    const gradient = renderReflection();
    const native = nativeAlphas(gradient);
    for (const [index, stop] of stops(gradient).entries()) {
      expect(typeof stop.props.stopOpacity).toBe("number");
      const color = normalizeColor(String(stop.props.stopColor));
      expect(color).not.toBeNull();
      const colorAlpha = (color! & 255) / 255;
      expect(colorAlpha).toBe(1);
      const browserAlpha = colorAlpha * Number(stop.props.stopOpacity);
      expect(Math.abs(native[index] - browserAlpha)).toBeLessThanOrEqual(
        1 / 255,
      );
    }
  });

  it("keeps the highlight decorative, noninteractive and out of screen-reader navigation", () => {
    renderReflection();
    const overlay = runtime.views[0];
    expect(overlay.pointerEvents).toBe("none");
    expect(overlay.accessibilityElementsHidden).toBe(true);
    expect(overlay.importantForAccessibility).toBe("no-hide-descendants");
  });

  it("gives multiple mounted reflection gradients independent ids", () => {
    renderToStaticMarkup(
      React.createElement(
        React.Fragment,
        null,
        React.createElement(GlassReflection),
        React.createElement(GlassReflection),
      ),
    );
    const ids = runtime.gradients.map((gradient) => gradient.id);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
  });
});
