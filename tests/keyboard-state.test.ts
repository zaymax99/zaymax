import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useKeyboardState } from "../hooks/use-keyboard-state";

const runtime = vi.hoisted(() => ({
  effect: vi.fn(),
  state: vi.fn(),
  os: "web",
  keyboardListener: vi.fn(),
  keyboardVisible: false,
}));
vi.mock("react", () => ({
  useEffect: runtime.effect,
  useState: runtime.state,
}));
vi.mock("react-native", () => ({
  Platform: {
    get OS() {
      return runtime.os;
    },
  },
  Keyboard: {
    isVisible: () => runtime.keyboardVisible,
    metrics: () => undefined,
    addListener: runtime.keyboardListener,
  },
}));

let activeElement: unknown;
let cleanup: (() => void) | undefined;
let values: unknown[];
const listeners = new Map<string, (event: { target?: unknown }) => void>();
const input = { tagName: "INPUT" };
const button = { tagName: "BUTTON" };

function KeyboardStateHarness(waitForDidHide = false) {
  let cursor = 0;
  values = [];
  runtime.state.mockImplementation((initial: unknown) => {
    const index = cursor++;
    values[index] = initial;
    return [
      initial,
      (next: unknown) => {
        values[index] = next;
      },
    ];
  });
  useKeyboardState({ waitForDidHide });
  cleanup = runtime.effect.mock.lastCall![0]();
}
function focus(target: unknown) {
  activeElement = target;
  listeners.get("focusin")?.({ target });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  listeners.clear();
  runtime.os = "web";
  runtime.keyboardVisible = false;
  activeElement = null;
  vi.stubGlobal("window", {
    addEventListener: (
      name: string,
      callback: (event: { target?: unknown }) => void,
    ) => listeners.set(name, callback),
    removeEventListener: (name: string) => listeners.delete(name),
    setTimeout,
  });
  vi.stubGlobal("document", {
    get activeElement() {
      return activeElement;
    },
  });
  runtime.keyboardListener.mockImplementation(
    (name: string, callback: (event: unknown) => void) => {
      listeners.set(name, callback);
      return { remove: () => listeners.delete(name) };
    },
  );
});
afterEach(() => {
  cleanup?.();
  cleanup = undefined;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("keyboard visibility shared by the tab bar and floating controls", () => {
  it("clears keyboard mode when an input blurs into a dialog/action button", () => {
    KeyboardStateHarness();
    focus(input);
    expect(values[1]).toBe(true);
    listeners.get("focusout")!({});
    focus(button);
    expect(values[1]).toBe(false);
    vi.advanceTimersByTime(150);
    expect(values[1]).toBe(false);
  });

  it("keeps keyboard mode during an input-to-input focus transfer", () => {
    KeyboardStateHarness();
    focus(input);
    listeners.get("focusout")!({});
    focus({ tagName: "TEXTAREA" });
    vi.advanceTimersByTime(150);
    expect(values[1]).toBe(true);
  });

  it("clears mode on blur to the page, without another focusin", () => {
    KeyboardStateHarness();
    focus(input);
    activeElement = { tagName: "BODY" };
    listeners.get("focusout")!({});
    vi.advanceTimersByTime(120);
    expect(values[1]).toBe(false);
  });

  it("detects an input that was focused before the hook mounted", () => {
    activeElement = input;
    KeyboardStateHarness();
    expect(values[1]).toBe(true);
  });

  it("removes listeners and pending blur checks on unmount", () => {
    KeyboardStateHarness();
    focus(input);
    listeners.get("focusout")!({});
    cleanup!();
    cleanup = undefined;
    expect(listeners.size).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([false, true])(
    "keeps native iOS hide timing intact (waitForDidHide=%s)",
    (waitForDidHide) => {
      runtime.os = "ios";
      KeyboardStateHarness(waitForDidHide);
      listeners.get("keyboardWillShow")!({
        endCoordinates: { height: 300 },
      } as never);
      expect(values).toEqual([300, true]);
      expect(
        listeners.has(waitForDidHide ? "keyboardDidHide" : "keyboardWillHide"),
      ).toBe(true);
      listeners.get(waitForDidHide ? "keyboardDidHide" : "keyboardWillHide")!(
        {},
      );
      expect(values).toEqual([0, false]);
    },
  );

  it.each([false, true])(
    "tracks changes to an already visible iOS keyboard (waitForDidHide=%s)",
    (waitForDidHide) => {
      runtime.os = "ios";
      KeyboardStateHarness(waitForDidHide);
      listeners.get("keyboardWillShow")!({
        endCoordinates: { height: 300 },
      } as never);
      // Switching keyboard type / predictive bar can resize the keyboard
      // without a second show event. Floating controls must follow its frame.
      listeners.get("keyboardWillChangeFrame")?.({
        endCoordinates: { height: 346 },
      } as never);
      expect(values).toEqual([346, true]);
      listeners.get("keyboardWillChangeFrame")?.({
        endCoordinates: { height: 216 },
      } as never);
      expect(values).toEqual([216, true]);
    },
  );

  it("does not reopen hidden controls on a late iOS keyboard frame event", () => {
    runtime.os = "ios";
    KeyboardStateHarness(true);
    listeners.get("keyboardWillChangeFrame")?.({
      endCoordinates: { height: 300 },
    } as never);
    expect(values).toEqual([0, false]);
    listeners.get("keyboardWillShow")!({
      endCoordinates: { height: 300 },
    } as never);
    listeners.get("keyboardDidHide")!({});
    listeners.get("keyboardWillChangeFrame")?.({
      endCoordinates: { height: 300 },
    } as never);
    expect(values).toEqual([0, false]);
    cleanup!();
    cleanup = undefined;
    expect(listeners.size).toBe(0);
  });

  it("keeps Android on its supported did-show/did-hide events", () => {
    runtime.os = "android";
    KeyboardStateHarness();
    expect(listeners.has("keyboardWillChangeFrame")).toBe(false);
    listeners.get("keyboardDidShow")!({
      endCoordinates: { height: 260 },
    } as never);
    expect(values).toEqual([260, true]);
    listeners.get("keyboardDidHide")!({});
    expect(values).toEqual([0, false]);
  });
});
