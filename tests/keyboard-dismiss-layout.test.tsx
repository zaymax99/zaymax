import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { KeyboardDismissButton } from "../components/keyboard-dismiss-button";

vi.mock("react-native", () => ({
  Keyboard: { dismiss: vi.fn() },
  Platform: { OS: "ios" },
  Text: "Text",
  View: "View",
}));
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ bottom: 34 }),
}));
vi.mock("@/components/ui/icon-symbol", () => ({ IconSymbol: "IconSymbol" }));
vi.mock("@/components/glass-button", () => ({ GlassButton: "GlassButton" }));
vi.mock("@/hooks/use-colors", () => ({
  useColors: () => ({ foreground: "white", primary: "white" }),
}));
vi.mock("@/hooks/use-keyboard-state", () => ({
  useKeyboardState: () => ({ keyboardHeight: 320, isVisible: true }),
}));
vi.mock("@/lib/haptics", () => ({ hapticTap: vi.fn() }));
vi.mock("@/lib/i18n", () => ({
  useLanguage: () => ({ t: (de: string) => de }),
}));
afterEach(() => vi.unstubAllGlobals());

describe("floating keyboard dismissal at large text sizes", () => {
  it("bounds the button to both screen edges and wraps its label instead of overflowing", () => {
    vi.stubGlobal("React", React);
    const wrapper = KeyboardDismissButton()!;
    const button = wrapper.props.children;
    const label = React.Children.toArray(
      button.props.children,
    )[1] as React.ReactElement<{ style: object }>;
    expect(wrapper.props.style).toMatchObject({
      left: 16,
      right: 16,
      bottom: 330,
      alignItems: "flex-start",
    });
    expect(button.props.style).toMatchObject({ maxWidth: "100%" });
    expect(button.props.surfaceStyle).toMatchObject({
      minHeight: 44,
      paddingVertical: 8,
    });
    expect(button.props.surfaceStyle.height).toBeUndefined();
    expect(label.props.style).toMatchObject({ flexShrink: 1 });
  });
});
