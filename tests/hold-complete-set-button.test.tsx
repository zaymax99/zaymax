import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  HOLD_COMPLETE_MS,
  HoldCompleteSetButton,
} from "../components/hold-complete-set-button";

const mocks = vi.hoisted(() => ({
  useState: vi.fn(),
  useEffect: vi.fn(),
  useRef: vi.fn(),
  useSharedValue: vi.fn(),
  timing: vi.fn((value: unknown) => value),
  cancel: vi.fn(),
  reduceMotion: true,
}));

vi.mock("react", () => ({
  default: {
    createElement: (
      type: unknown,
      props: Record<string, unknown> | null,
      ...children: unknown[]
    ) => ({
      type,
      props: {
        ...props,
        children: children.length <= 1 ? children[0] : children,
      },
    }),
  },
  useEffect: mocks.useEffect,
  useRef: mocks.useRef,
  useState: mocks.useState,
}));
vi.mock("react/jsx-runtime", () => ({
  jsx: (type: unknown, props: Record<string, unknown>) => ({ type, props }),
  jsxs: (type: unknown, props: Record<string, unknown>) => ({ type, props }),
}));
vi.mock("react-native", () => ({
  Pressable: "Pressable",
  Text: "Text",
  View: "View",
}));
vi.mock("react-native-reanimated", () => ({
  default: { View: "AnimatedView" },
  cancelAnimation: mocks.cancel,
  Easing: {
    linear: "linear",
    cubic: "cubic",
    out: (value: unknown) => value,
  },
  useSharedValue: mocks.useSharedValue,
  useAnimatedStyle: (callback: () => unknown) => callback(),
  withTiming: mocks.timing,
}));
vi.mock("@/lib/glass-preferences", () => ({
  useGlassPreferences: () => ({ reduceMotion: mocks.reduceMotion }),
}));
vi.mock("@/hooks/use-colors", () => ({
  useColors: () => ({ foreground: "white" }),
}));

type Props = Record<string, unknown>;
type Slot = { value: unknown; cleanup?: () => void };
type Tree = { type: unknown; props: Props };

const hosts: Host[] = [];

class Host {
  private slots: Slot[] = [];
  private cursor = 0;
  node!: Tree;
  constructor(public props: Props) {
    hosts.push(this);
    mocks.useState.mockImplementation((initial: unknown) => {
      const index = this.cursor++;
      const slot = (this.slots[index] ??= { value: initial });
      return [
        slot.value,
        (next: unknown) => {
          slot.value = typeof next === "function" ? next(slot.value) : next;
        },
      ];
    });
    mocks.useRef.mockImplementation((initial: unknown) => {
      const index = this.cursor++;
      const slot = (this.slots[index] ??= { value: { current: initial } });
      return slot.value;
    });
    mocks.useSharedValue.mockImplementation((initial: unknown) => {
      const index = this.cursor++;
      const slot = (this.slots[index] ??= { value: { value: initial } });
      return slot.value;
    });
    mocks.useEffect.mockImplementation((effect: () => (() => void) | void) => {
      const index = this.cursor++;
      const slot = (this.slots[index] ??= { value: null });
      if (!slot.cleanup) {
        const cleanup = effect();
        slot.cleanup = typeof cleanup === "function" ? cleanup : undefined;
      }
    });
  }

  render() {
    this.cursor = 0;
    this.node = HoldCompleteSetButton(this.props as never) as Tree;
    return this.node;
  }

  event(name: string) {
    const handler = this.node.props[name];
    if (typeof handler !== "function") throw new Error(`Missing ${name}`);
    handler();
  }

  unmount() {
    for (const slot of this.slots) slot.cleanup?.();
  }
}

function mount(onComplete = vi.fn()) {
  const host = new Host({
    testID: "active-complete-set",
    checked: false,
    label: "Satz fertig",
    accessibilityLabel: "Satz 1 abhaken",
    onComplete,
  });
  host.render();
  return { host, onComplete };
}

beforeEach(() => {
  vi.useFakeTimers();
  mocks.reduceMotion = true;
});

afterEach(() => {
  for (const host of hosts.splice(0)) host.unmount();
  vi.useRealTimers();
});

describe("hold to complete a set", () => {
  it("completes only after the hold duration", () => {
    const { host, onComplete } = mount();
    host.event("onPressIn");
    vi.advanceTimersByTime(HOLD_COMPLETE_MS - 1);
    expect(onComplete).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onComplete).toHaveBeenCalledOnce();
  });

  it("does not complete when the finger lifts early", () => {
    const { host, onComplete } = mount();
    host.event("onPressIn");
    vi.advanceTimersByTime(400);
    host.event("onPressOut");
    host.event("onPress");
    vi.advanceTimersByTime(HOLD_COMPLETE_MS);
    expect(onComplete).not.toHaveBeenCalled();
  });

  it("cancels when the finger moves off the button", () => {
    const { host, onComplete } = mount();
    host.event("onPressIn");
    vi.advanceTimersByTime(700);
    host.event("onPressOut");
    vi.advanceTimersByTime(HOLD_COMPLETE_MS);
    expect(onComplete).not.toHaveBeenCalled();
    expect(host.node.props.pressRetentionOffset).toBe(0);
  });

  it("ignores a short tap on release", () => {
    const { host, onComplete } = mount();
    host.event("onPressIn");
    host.event("onPressOut");
    host.event("onPress");
    expect(onComplete).not.toHaveBeenCalled();
  });
});
