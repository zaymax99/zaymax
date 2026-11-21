import { createRequire } from "node:module";
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WebAlertHost } from "../components/web-alert-host";
import {
  Alert,
  getWebAlertSnapshot,
  subscribeWebAlerts,
} from "../lib/app-alert";

const { renderToStaticMarkup } = createRequire(import.meta.url)(
  "react-dom/server",
) as {
  renderToStaticMarkup: (node: React.ReactNode) => string;
};
type Props = Record<string, unknown> & {
  children?: React.ReactNode;
  onPress?: (event: { nativeEvent: { detail?: number } }) => void;
  onFocus?: () => void;
  onShow?: () => void;
  onRequestClose?: () => void;
};
const runtime = vi.hoisted(() => ({
  platform: { OS: "web" },
  nodes: [] as Props[],
  effects: [] as (() => void | (() => void))[],
  focused: vi.fn(),
}));
vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useEffect: (effect: () => void | (() => void)) => {
      runtime.effects.push(effect);
    },
    useSyncExternalStore: (_subscribe: unknown, getSnapshot: () => unknown) =>
      getSnapshot(),
  };
});
vi.mock("react-native", async () => {
  const { createElement } = await import("react");
  const primitive = (tag: string) => (props: Props) => {
    runtime.nodes.push(props);
    if (typeof props.ref === "function") props.ref({ focus: runtime.focused });
    return createElement(tag, { "data-testid": props.testID }, props.children);
  };
  return {
    Platform: runtime.platform,
    Alert: { alert: vi.fn() },
    Modal: primitive("section"),
    View: primitive("div"),
    ScrollView: primitive("div"),
    Pressable: primitive("button"),
    Text: primitive("span"),
    StyleSheet: { create: (value: unknown) => value, absoluteFill: {} },
  };
});
vi.mock("@/lib/app-alert", async () => import("../lib/app-alert"));
vi.mock(
  "@/constants/zaymax-design",
  async () => import("../constants/zaymax-design"),
);

let unsubscribe: () => void;
let cleanups: (() => void)[];
let keyboardHandler: ((event: KeyboardEvent) => void) | undefined;
const documentMock = {
  addEventListener: vi.fn(
    (_name: string, listener: (event: KeyboardEvent) => void) => {
      keyboardHandler = listener;
    },
  ),
  removeEventListener: vi.fn(),
};
beforeEach(() => {
  vi.clearAllMocks();
  runtime.platform.OS = "web";
  runtime.nodes = [];
  runtime.effects = [];
  keyboardHandler = undefined;
  cleanups = [];
  unsubscribe = subscribeWebAlerts(() => undefined);
  vi.stubGlobal("React", React);
  vi.stubGlobal("document", documentMock);
});
afterEach(async () => {
  cleanups.forEach((cleanup) => cleanup());
  unsubscribe();
  await Promise.resolve();
  vi.unstubAllGlobals();
});
function render() {
  const result = renderToStaticMarkup(<WebAlertHost />);
  for (const effect of runtime.effects.splice(0)) {
    const cleanup = effect();
    if (cleanup) cleanups.push(cleanup);
  }
  return result;
}
function button(index: number) {
  return runtime.nodes.find(
    (props) => props.testID === `web-alert-button-${index}`,
  )!;
}
function key(patch: Partial<KeyboardEvent> = {}) {
  const event = {
    key: "Enter",
    repeat: false,
    isComposing: false,
    preventDefault: vi.fn(),
    stopPropagation: vi.fn(),
    ...patch,
  };
  keyboardHandler?.(event as unknown as KeyboardEvent);
  return event;
}

describe("web alert host", () => {
  it("renders complete existing copy, accessible actions and destructive styling with 48px targets", () => {
    Alert.alert("Training abbrechen?", "Die laufende Einheit wird verworfen.", [
      { text: "Weiter trainieren", style: "cancel" },
      { text: "Training abbrechen", style: "destructive" },
    ]);
    const markup = render();
    expect(markup).toContain("Training abbrechen?");
    expect(markup).toContain("Die laufende Einheit wird verworfen.");
    expect(markup).toContain("Weiter trainieren");
    const ordinary = button(0);
    const destructive = button(1);
    expect(ordinary.accessibilityRole).toBe("button");
    expect(destructive.accessibilityLabel).toBe("Training abbrechen");
    const style = destructive.style as (state: {
      pressed: boolean;
      focused?: boolean;
    }) => unknown[];
    expect(style({ pressed: false })).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ minHeight: 48 }),
        expect.objectContaining({ borderColor: "#6A363A" }),
      ]),
    );
    expect(style({ pressed: false, focused: true })).toEqual(
      expect.arrayContaining([
        // Keyboard focus ring uses the gold Fokus action colour.
        expect.objectContaining({ borderColor: "#E8C46C" }),
      ]),
    );
    const modal = runtime.nodes.find((props) => props.onShow)!;
    expect(modal.accessibilityLabel).toBe("Training abbrechen?");
    modal.onShow?.();
    expect(runtime.focused).toHaveBeenCalledOnce();
  });

  it("runs a clicked action once, ignores double-click detail and stale handlers", () => {
    const action = vi.fn();
    Alert.alert("Finish?", "", [{ text: "Finish", onPress: action }]);
    render();
    const onPress = button(0).onPress!;
    onPress({ nativeEvent: { detail: 2 } });
    expect(action).not.toHaveBeenCalled();
    onPress({ nativeEvent: { detail: 1 } });
    onPress({ nativeEvent: { detail: 1 } });
    expect(action).toHaveBeenCalledOnce();
  });

  it("routes Escape through Modal cancellation without accepting a destructive action", () => {
    const cancel = vi.fn();
    const remove = vi.fn();
    Alert.alert("Delete?", "", [
      { text: "Keep", style: "cancel", onPress: cancel },
      { text: "Delete", style: "destructive", onPress: remove },
    ]);
    render();
    // RN-Web's Modal owns keyup/Escape so a second listener cannot dismiss the
    // next queued dialog on the same physical keystroke.
    key({ key: "Escape" });
    expect(cancel).not.toHaveBeenCalled();
    runtime.nodes.find((props) => props.onRequestClose)?.onRequestClose?.();
    expect(cancel).toHaveBeenCalledOnce();
    expect(remove).not.toHaveBeenCalled();
  });

  it("uses Enter for the focused action, consumes the event and ignores repeat/IME", () => {
    const cancel = vi.fn();
    const finish = vi.fn();
    Alert.alert("Finish?", "", [
      { text: "Continue", style: "cancel", onPress: cancel },
      { text: "Finish", onPress: finish },
    ]);
    render();
    button(1).onFocus?.();
    key({ repeat: true });
    key({ isComposing: true });
    expect(finish).not.toHaveBeenCalled();
    const event = key();
    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(event.stopPropagation).toHaveBeenCalledOnce();
    expect(finish).toHaveBeenCalledOnce();
    expect(cancel).not.toHaveBeenCalled();
    expect(getWebAlertSnapshot()).toBeNull();
  });

  it("removes its capture keyboard listener on cleanup", () => {
    Alert.alert("Information");
    render();
    const handler = keyboardHandler;
    cleanups.splice(0).forEach((cleanup) => cleanup());
    expect(documentMock.removeEventListener).toHaveBeenCalledWith(
      "keydown",
      handler,
      true,
    );
  });

  it.each(["ios", "android"])(
    "adds no modal or browser listener on %s",
    (platform) => {
      runtime.platform.OS = platform;
      expect(render()).toBe("");
      expect(documentMock.addEventListener).not.toHaveBeenCalled();
    },
  );
});
