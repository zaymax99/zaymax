import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PrivacyScreen from "../app/privacy";

vi.mock("@/lib/app-alert", async () => ({
  Alert: (await import("react-native")).Alert,
}));

const mocks = vi.hoisted(() => ({
  openURL: vi.fn(),
  alert: vi.fn(),
  language: 0,
}));
vi.mock("react/jsx-runtime", () => ({
  jsx: (type: unknown, props: unknown) => ({ type, props }),
  jsxs: (type: unknown, props: unknown) => ({ type, props }),
}));
vi.mock("react-native", () => ({
  ScrollView: "ScrollView",
  Text: "Text",
  View: "View",
  Alert: { alert: mocks.alert },
  Linking: { openURL: mocks.openURL },
}));
vi.mock("expo-constants", () => ({
  default: { expoConfig: { version: "1.0.4" } },
}));
vi.mock("expo-router", () => ({ useRouter: () => ({}) }));
vi.mock("@/components/glass-material", () => ({
  GlassMaterial: "GlassMaterial",
}));
vi.mock("@/components/glass-button", () => ({ GlassButton: "GlassButton" }));
vi.mock("@/components/gold-accent", () => ({ GoldAccent: "GoldAccent" }));
vi.mock("@/components/screen-container", () => ({
  ScreenContainer: "ScreenContainer",
}));
vi.mock("@/components/ui/icon-symbol", () => ({ IconSymbol: "IconSymbol" }));
vi.mock("@/constants/zaymax-design", () => ({
  ZAYMAX_DESIGN: { typography: {} },
}));
vi.mock("@/hooks/use-colors", () => ({
  useColors: () => ({ foreground: "white" }),
}));
vi.mock("@/lib/haptics", () => ({ hapticTap: vi.fn() }));
vi.mock("@/lib/i18n", () => ({
  useLanguage: () => ({
    t: (...values: string[]) => values[mocks.language] ?? values[0],
  }),
}));

type Node = { props?: Record<string, unknown> & { children?: unknown } };
function findWebsite(value: unknown): Node | undefined {
  if (Array.isArray(value)) {
    for (const child of value) {
      const result = findWebsite(child);
      if (result) return result;
    }
  } else if (value && typeof value === "object") {
    const node = value as Node;
    if (node.props?.testID === "privacy-website-link") return node;
    return findWebsite(node.props?.children);
  }
}

beforeEach(() => {
  vi.stubGlobal("React", React);
  vi.clearAllMocks();
  mocks.language = 0;
  mocks.openURL.mockResolvedValue(undefined);
});

afterEach(() => vi.unstubAllGlobals());

describe("privacy website contact", () => {
  it("does not contact the website until the user taps the accessible text link", async () => {
    const link = findWebsite(PrivacyScreen())!;
    expect(mocks.openURL).not.toHaveBeenCalled();
    expect(link.props?.accessibilityRole).toBe("link");
    expect(link.props?.style).toMatchObject({ minHeight: 44 });
    await (link.props!.onPress as () => Promise<void>)();
    expect(mocks.openURL).toHaveBeenCalledTimes(1);
    expect(mocks.openURL).toHaveBeenCalledWith("https://zaymax.net");
    expect(mocks.alert).not.toHaveBeenCalled();
  });

  it.each([
    [
      0,
      "Website nicht geöffnet",
      "Öffne zaymax.net bitte direkt in deinem Browser.",
    ],
    [
      1,
      "Website could not be opened",
      "Please open zaymax.net directly in your browser.",
    ],
    [
      2,
      "Nie udało się otworzyć strony",
      "Otwórz zaymax.net bezpośrednio w przeglądarce.",
    ],
  ])(
    "offers a manual fallback in language %s if the browser cannot open",
    async (language, title, message) => {
      mocks.language = language as number;
      mocks.openURL.mockRejectedValue(new Error("unavailable"));
      const link = findWebsite(PrivacyScreen())!;
      await expect(
        (link.props!.onPress as () => Promise<void>)(),
      ).resolves.toBeUndefined();
      expect(mocks.alert).toHaveBeenCalledTimes(1);
      expect(mocks.alert).toHaveBeenCalledWith(title, message);
    },
  );
});
