import { createRequire } from "node:module";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MotionPressable } from "../components/motion-pressable";

const mocks = vi.hoisted(() => ({
  useState: vi.fn(),
  useEffect: vi.fn(),
  useSharedValue: vi.fn(),
  timing: vi.fn(),
  cancel: vi.fn(),
  reduceMotion: false,
  platform: "ios",
}));
vi.mock("react", () => ({
  forwardRef: (render: unknown) => render,
  useEffect: mocks.useEffect,
  useState: mocks.useState,
}));
vi.mock("react-native", () => ({
  Platform: {
    get OS() {
      return mocks.platform;
    },
  },
  Pressable: "Pressable",
  StyleSheet: { flatten: (style: unknown) => flatten(style) },
}));
vi.mock("react-native-reanimated", () => ({
  default: { createAnimatedComponent: () => "AnimatedPressable" },
  cancelAnimation: mocks.cancel,
  Easing: { cubic: "cubic", out: (value: unknown) => `out-${value}` },
  useSharedValue: mocks.useSharedValue,
  useAnimatedStyle: (callback: () => unknown) => callback(),
  withTiming: mocks.timing,
}));
vi.mock("@/lib/glass-preferences", () => ({
  useGlassPreferences: () => ({ reduceMotion: mocks.reduceMotion }),
}));

type Props = Record<string, unknown>;
type Slot = { value: unknown; deps?: unknown[]; cleanup?: () => void };
function flatten(style: unknown): Props {
  return Array.isArray(style)
    ? Object.assign({}, ...style.map(flatten))
    : style && typeof style === "object"
      ? (style as Props)
      : {};
}
const hosts: Host[] = [];
class Host {
  private slots: Slot[] = [];
  private cursor = 0;
  private effects: (() => void)[] = [];
  readonly ref = { current: null };
  node!: { props: Props };
  constructor(public props: Props = {}) {
    hosts.push(this);
    mocks.useState.mockImplementation((initial: unknown) => {
      const index = this.cursor++;
      const slot = (this.slots[index] ??= { value: initial });
      return [
        slot.value,
        (next: unknown) => {
          slot.value = next;
        },
      ];
    });
    mocks.useSharedValue.mockImplementation((initial: unknown) => {
      const index = this.cursor++;
      this.slots[index] ??= { value: { value: initial } };
      return this.slots[index].value;
    });
    mocks.useEffect.mockImplementation(
      (effect: () => (() => void) | void, deps: unknown[]) => {
        const index = this.cursor++;
        const previous = this.slots[index];
        if (
          previous?.deps &&
          previous.deps.length === deps.length &&
          deps.every((value, i) => Object.is(value, previous.deps![i]))
        )
          return;
        const slot: Slot = { value: undefined, deps };
        this.slots[index] = slot;
        this.effects.push(() => {
          previous?.cleanup?.();
          slot.cleanup = effect() || undefined;
        });
      },
    );
    this.render();
  }
  render() {
    this.cursor = 0;
    this.node = (
      MotionPressable as unknown as (
        props: Props,
        ref: unknown,
      ) => { props: Props }
    )(this.props, this.ref);
    for (const effect of this.effects.splice(0)) effect();
  }
  event(name: string, event: unknown = {}) {
    (this.node.props[name] as (event: unknown) => void)(event);
    this.render();
  }
  get style() {
    return flatten(this.node.props.style);
  }
  unmount() {
    for (const slot of this.slots) slot.cleanup?.();
  }
}
beforeEach(() => {
  vi.resetAllMocks();
  mocks.reduceMotion = false;
  mocks.platform = "ios";
  mocks.timing.mockImplementation((value) => value);
  vi.stubGlobal("React", {
    createElement: (type: unknown, props: Props) => ({ type, props }),
  });
});

describe("web accessibility-state parity", () => {
  it.each([true, false, "mixed"])(
    "maps a %s checked state without changing the native state object",
    (checked) => {
      mocks.platform = "web";
      const state = {
        checked,
        selected: false,
        disabled: false,
        busy: true,
        expanded: false,
      };
      const host = new Host({ accessibilityState: state });
      expect(host.node.props).toMatchObject({
        "aria-checked": checked,
        "aria-selected": false,
        "aria-disabled": false,
        "aria-busy": true,
        "aria-expanded": false,
      });
      expect(host.node.props.accessibilityState).toBe(state);
    },
  );

  it("preserves explicit ARIA states rather than replacing them with native states", () => {
    mocks.platform = "web";
    const host = new Host({
      accessibilityState: {
        checked: true,
        selected: true,
        disabled: true,
        busy: true,
        expanded: true,
      },
      "aria-checked": "mixed",
      "aria-selected": false,
      "aria-disabled": false,
      "aria-busy": false,
      "aria-expanded": false,
    });
    expect(host.node.props).toMatchObject({
      "aria-checked": "mixed",
      "aria-selected": false,
      "aria-disabled": false,
      "aria-busy": false,
      "aria-expanded": false,
      accessibilityDisabled: false,
    });
  });

  it("does not add undefined ARIA attributes or erase existing attributes when no state is supplied", () => {
    mocks.platform = "web";
    const host = new Host({ "aria-checked": false, "aria-label": "Workout" });
    expect(host.node.props["aria-checked"]).toBe(false);
    expect(host.node.props["aria-label"]).toBe("Workout");
    for (const key of [
      "aria-selected",
      "aria-disabled",
      "aria-busy",
      "aria-expanded",
      "accessibilityDisabled",
    ])
      expect(Object.hasOwn(host.node.props, key)).toBe(false);
    host.props = {
      accessibilityState: { checked: false },
      "aria-checked": undefined,
    };
    host.render();
    expect(host.node.props["aria-checked"]).toBe(false);
  });

  it("does not add web aliases on native platforms", () => {
    const state = {
      checked: true,
      disabled: true,
      selected: true,
      busy: true,
      expanded: true,
    };
    const host = new Host({ accessibilityState: state });
    expect(host.node.props.accessibilityState).toBe(state);
    expect(
      Object.keys(host.node.props).filter(
        (key) => key.startsWith("aria-") || key === "accessibilityDisabled",
      ),
    ).toEqual([]);
  });

  it("reaches actual RN Web HTML with checked/selected/busy/expanded and semantic disabled states", () => {
    mocks.platform = "web";
    const require = createRequire(import.meta.url);
    const React = require("react") as typeof import("react");
    const { renderToStaticMarkup } = require("react-dom/server") as {
      renderToStaticMarkup: (node: import("react").ReactNode) => string;
    };
    const { Pressable } = require("react-native-web") as {
      Pressable: import("react").ComponentType<Props>;
    };
    const host = new Host({
      accessibilityRole: "checkbox",
      accessibilityState: {
        checked: "mixed",
        selected: false,
        disabled: true,
        busy: true,
        expanded: false,
      },
    });
    const html = renderToStaticMarkup(
      React.createElement(Pressable, host.node.props),
    );
    for (const attribute of [
      'aria-checked="mixed"',
      'aria-selected="false"',
      'aria-disabled="true"',
      'aria-busy="true"',
      'aria-expanded="false"',
    ])
      expect(html).toContain(attribute);
    expect(host.node.props.disabled).toBeUndefined();
    host.props = {
      accessibilityRole: "checkbox",
      accessibilityState: { checked: true, busy: true },
      "aria-checked": false,
      "aria-busy": false,
    };
    host.render();
    const overrideHtml = renderToStaticMarkup(
      React.createElement(Pressable, host.node.props),
    );
    expect(overrideHtml).toContain('aria-checked="false"');
    expect(overrideHtml).toContain('aria-busy="false"');
    // Like native Pressable, the functional disabled prop wins contradictory
    // semantic-only states; this must not silently change click behavior.
    host.props = { disabled: false, accessibilityState: { disabled: true } };
    host.render();
    const enabledHtml = renderToStaticMarkup(
      React.createElement(Pressable, host.node.props),
    );
    expect(enabledHtml).not.toContain('aria-disabled="true"');
    expect(host.node.props.disabled).toBe(false);
  });
});
afterEach(() => {
  for (const host of hosts.splice(0)) host.unmount();
  vi.unstubAllGlobals();
});

describe("subtle responsive press feedback", () => {
  it("uses a small quick compression and a slightly softer short release without bounce", () => {
    const host = new Host();
    host.event("onPressIn");
    const [scale, press] = mocks.timing.mock.calls[0];
    expect(scale).toBeGreaterThanOrEqual(0.985);
    expect(scale).toBeLessThan(1);
    expect(press.duration).toBeLessThanOrEqual(90);
    host.event("onPressOut");
    const [released, release] = mocks.timing.mock.calls[1];
    expect(released).toBe(1);
    expect(release.duration).toBeGreaterThan(press.duration);
    expect(release.duration).toBeLessThanOrEqual(150);
    expect(mocks.timing).toHaveBeenCalledTimes(2);
  });

  it("preserves caller transforms, pressed/hovered styles, events, children and refs", () => {
    const onPressIn = vi.fn(),
      onPressOut = vi.fn(),
      onHoverIn = vi.fn(),
      onHoverOut = vi.fn(),
      onPress = vi.fn();
    const children = vi.fn();
    const host = new Host({
      onPressIn,
      onPressOut,
      onHoverIn,
      onHoverOut,
      onPress,
      children,
      style: ({
        pressed,
        hovered,
      }: {
        pressed: boolean;
        hovered: boolean;
      }) => ({
        opacity: pressed ? 0.8 : 1,
        borderWidth: hovered ? 2 : 1,
        transform: [{ translateX: 7 }, { rotate: "3deg" }],
      }),
    });
    const event = { nativeEvent: { timestamp: 123 } };
    host.event("onHoverIn", event);
    expect(host.style.borderWidth).toBe(2);
    host.event("onPressIn", event);
    expect(host.style.opacity).toBe(0.8);
    expect(host.style.transform).toEqual([
      { translateX: 7 },
      { rotate: "3deg" },
      { scale: 0.988 },
    ]);
    host.event("onPressOut", event);
    host.event("onHoverOut", event);
    host.event("onPress", event);
    for (const callback of [
      onPressIn,
      onPressOut,
      onHoverIn,
      onHoverOut,
      onPress,
    ]) {
      expect(callback).toHaveBeenCalledTimes(1);
      expect(callback).toHaveBeenCalledWith(event);
    }
    expect(host.node.props.children).toBe(children);
    expect(host.node.props.ref).toBe(host.ref);
  });

  it.each(["reduceMotion", "nativeInteractive", "disabled"])(
    "does not add a scale animation for %s",
    (mode) => {
      mocks.reduceMotion = mode === "reduceMotion";
      const host = new Host({
        animatePress: mode !== "nativeInteractive",
        disabled: mode === "disabled",
        style: { transform: [{ translateY: 4 }] },
      });
      host.event("onPressIn");
      host.event("onPressOut");
      expect(mocks.timing).not.toHaveBeenCalled();
      expect(host.style.transform).toEqual([{ translateY: 4 }]);
    },
  );

  it("preserves a caller's web string transform rather than replacing it", () => {
    const host = new Host({
      style: { transform: "translateX(7px) rotate(3deg)" },
    });
    host.event("onPressIn");
    expect(host.style.transform).toBe("translateX(7px) rotate(3deg)");
    expect(mocks.timing).not.toHaveBeenCalled();
  });

  it("cancels active scaling when Reduce Motion is enabled and when unmounted", () => {
    const host = new Host();
    host.event("onPressIn");
    mocks.reduceMotion = true;
    host.render();
    expect(host.style.transform).toBeUndefined();
    expect(mocks.cancel).toHaveBeenCalledTimes(1);
    mocks.reduceMotion = false;
    host.render();
    expect(host.style.transform).toEqual([{ scale: 1 }]);
    host.unmount();
    expect(mocks.cancel).toHaveBeenCalledTimes(2);
  });
});
