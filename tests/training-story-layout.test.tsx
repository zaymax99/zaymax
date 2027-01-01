import { createRequire } from "node:module";
import * as React from "react";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  TrainingStory,
  trainingStoryCaptureSize,
} from "../components/training-story";
import {
  trainingStoryCopy,
  type TrainingStoryData,
} from "../lib/training-story";

type ElementProps = {
  children?: React.ReactNode;
  style?: Record<string, unknown>;
  [key: string]: unknown;
};
type Rendered = {
  kind: string;
  props: ElementProps;
  style: Record<string, unknown>;
};
const runtime = await vi.hoisted(async () => {
  // Metro resolves PNG require() values. Give Node the equivalent static asset
  // stub so the real component, including its image layout, can render in SSR.
  const { createRequire } = await import("node:module");
  const requireAsset = createRequire(import.meta.url);
  const previous = requireAsset.extensions[".png"];
  requireAsset.extensions[".png"] = (module) => {
    module.exports = { uri: "test-wordmark.png" };
  };
  return {
    width: 360,
    nodes: [] as Rendered[],
    restoreAssetLoader: () => {
      if (previous) requireAsset.extensions[".png"] = previous;
      else delete requireAsset.extensions[".png"];
    },
  };
});

const { renderToStaticMarkup } = createRequire(import.meta.url)(
  "react-dom/server",
) as {
  renderToStaticMarkup: (node: React.ReactNode) => string;
};
vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return { ...actual, useState: () => actual.useState(runtime.width) };
});
vi.mock("react-native", async () => {
  const { createElement } = await import("react");
  const native = (kind: string) => (props: ElementProps) => {
    runtime.nodes.push({ kind, props, style: props.style ?? {} });
    return createElement(
      kind === "Text" ? "span" : "div",
      { "data-testid": props.testID },
      props.children,
    );
  };
  return {
    View: native("View"),
    Text: native("Text"),
    Image: native("Image"),
    StyleSheet: { create: (styles: unknown) => styles, hairlineWidth: 1 },
  };
});
vi.mock("@/components/gold-accent", () => ({ GoldAccent: () => null }));
vi.mock(
  "@/constants/zaymax-design",
  async () => import("../constants/zaymax-design"),
);
vi.mock("@/lib/training-story", async () => import("../lib/training-story"));

const data: TrainingStoryData = {
  workoutTitle:
    "Mein langes Training — Kraft und Beweglichkeit für den ganzen Körper",
  exerciseCount: 8,
  completedSets: 32,
  durationSeconds: 3660,
  personalBestCount: 999,
  skippedExerciseCount: 2,
};
function render(
  language: "de" | "en" | "pl" = "de",
  storyData: TrainingStoryData = data,
) {
  runtime.nodes = [];
  const ref = React.createRef<never>();
  const html = renderToStaticMarkup(
    <TrainingStory ref={ref} data={storyData} language={language} />,
  );
  return { html, ref };
}

beforeEach(() => {
  vi.stubGlobal("React", React);
  runtime.width = 360;
});
afterEach(() => vi.unstubAllGlobals());
afterAll(() => runtime.restoreAssetLoader());

describe("rendered fixed-format training Story", () => {
  it.each(["de", "en", "pl"] as const)(
    "shares a pure Cardio session without empty strength metrics in %s",
    (language) => {
      const cardio: TrainingStoryData = {
        ...data,
        exerciseCount: 1,
        completedSets: 0,
        personalBestCount: 0,
        skippedExerciseCount: 0,
        durationSeconds: 1800,
        completedCardioCount: 1,
        cardioDurationSeconds: 1200,
        cardioDistanceKm: 2.4,
      };
      const { html } = render(language, cardio);
      const copy = trainingStoryCopy(cardio, language);
      expect(html).toContain(copy.minuteLabel);
      expect(html).toContain(copy.cardioSummary);
      expect(html).toContain(copy.cardioCompleteLabel);
      expect(html).not.toContain(copy.bestLabel);
      expect(html).not.toContain(copy.setLabel);
      const texts = runtime.nodes.filter((node) => node.kind === "Text");
      expect(texts.some((node) => node.props.children === 30)).toBe(true);
      expect(texts.some((node) => node.props.children === "20")).toBe(true);
    },
  );

  it("includes strength sets and a separate Cardio total in a mixed story", () => {
    const mixed = {
      ...data,
      completedCardioCount: 1,
      cardioDurationSeconds: 1200,
    };
    const { html } = render("de", mixed);
    const copy = trainingStoryCopy(mixed, "de");
    expect(html).toContain(copy.setLabel);
    expect(html).toContain(copy.bestLabel);
    expect(html).toContain("Cardio · 20 min");
    expect(html).not.toContain("km");
    expect(
      runtime.nodes.some((node) => node.props.children === data.completedSets),
    ).toBe(true);
  });

  it.each([180, 250, 360])(
    "scales all four content blocks into a complete 9:16 canvas at %i px",
    (width) => {
      runtime.width = width;
      const { html, ref } = render();
      const scale = width / 360;
      const canvas = runtime.nodes.find(
        (node) => node.props.testID === "training-story-canvas",
      )!;
      expect(canvas.style.aspectRatio).toBe(9 / 16);
      expect(canvas.props.collapsable).toBe(false);
      expect(canvas.props.ref).toBe(ref);
      expect(canvas.props.onLayout).toBeTypeOf("function");
      const texts = runtime.nodes.filter((node) => node.kind === "Text");
      const title = texts.find(
        (node) => node.props.children === data.workoutTitle,
      )!;
      const duration = texts.find((node) => node.props.children === 61)!;
      const eyebrow = texts[0];
      const stats = runtime.nodes.find(
        (node) => node.style.minHeight === 86 * scale,
      )!;
      const footer = runtime.nodes.find(
        (node) => node.style.minHeight === 48 * scale,
      )!;
      const wordmark = runtime.nodes.find((node) => node.kind === "Image")!;
      const skipped = texts.at(-1)!;
      expect(title.style.lineHeight).toBe(41 * scale);
      expect(duration.style.fontSize).toBe(94 * scale);
      expect(wordmark.style.width).toBe(142 * scale);
      expect(wordmark.style.height).toBe(24 * scale);
      expect(stats).toBeDefined();
      expect(footer).toBeDefined();
      // Worst case: three title lines and two best-performance lines. Include
      // every vertical inset/footer row, not just a snapshot/source-string guard.
      const requiredHeight =
        Number(canvas.style.paddingTop) +
        Number(canvas.style.paddingBottom) +
        Number(eyebrow.style.lineHeight) +
        Number(title.style.marginTop) +
        3 * Number(title.style.lineHeight) +
        Number(duration.style.lineHeight) +
        Number(stats.style.minHeight) +
        Math.max(Number(footer.style.minHeight), (2 * 17 + 20) * scale) +
        Number(skipped.style.marginTop) +
        Number(skipped.style.lineHeight) +
        Number(wordmark.style.marginTop) +
        Number(wordmark.style.height);
      expect(requiredHeight).toBeLessThan((width * 16) / 9);
      expect(html).toContain("999");
      expect(html).toContain("heute übersprungen");
      expect(runtime.nodes.some((node) => node.style.flex === 1)).toBe(true);
    },
  );

  it.each(["de", "en", "pl"] as const)(
    "keeps export typography deterministic and every %s feature visible",
    (language) => {
      runtime.width = 250;
      const { html } = render(language);
      const copy = trainingStoryCopy(data, language);
      for (const field of [
        copy.eyebrow,
        copy.exerciseLabel,
        copy.setLabel,
        copy.bestLabel,
        copy.skippedLabel,
      ])
        expect(html).toContain(field);
      const texts = runtime.nodes.filter((node) => node.kind === "Text");
      expect(texts.every((node) => node.props.allowFontScaling === false)).toBe(
        true,
      );
      const best = texts.find((node) =>
        React.Children.toArray(node.props.children).includes(copy.bestLabel),
      )!;
      expect(best.style).toMatchObject({
        flex: 1,
        minWidth: 0,
        textAlign: "center",
      });
    },
  );
});

describe("Story output resolution", () => {
  it.each([1, 2, 3])("produces 1080×1920 on iOS at pixel ratio %i", (ratio) => {
    const size = trainingStoryCaptureSize("ios", ratio);
    expect(size.width * ratio).toBe(1080);
    expect(size.height * ratio).toBe(1920);
  });
  it.each(["web", "android"])(
    "does not incorrectly divide the %s output by device pixel ratio",
    (platform) => {
      expect(trainingStoryCaptureSize(platform, 3)).toEqual({
        width: 1080,
        height: 1920,
      });
    },
  );
});
