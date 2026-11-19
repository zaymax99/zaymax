import { beforeEach, describe, expect, it, vi } from "vitest";

import { changeAppIcon, getAppIconState } from "../lib/app-icon-service";
import {
  getZaymaxAppIconsModule,
  type AppIconState,
} from "../native-packages/zaymax-app-icons";

const native = vi.hoisted(() => ({
  platform: { OS: "ios" },
  requireModule: vi.fn(),
  getState: vi.fn(),
  changeIcon: vi.fn(),
}));
vi.mock("react-native", () => ({ Platform: native.platform }));
vi.mock("expo", () => ({ requireOptionalNativeModule: native.requireModule }));

describe("native app icon service", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    native.platform.OS = "ios";
    native.requireModule.mockReturnValue({
      getState: native.getState,
      changeIcon: native.changeIcon,
    });
    native.getState.mockResolvedValue({ available: true, currentIcon: null });
    native.changeIcon.mockImplementation(async (name: string | null) => ({
      available: true,
      currentIcon: name,
    }));
  });

  it("reads the authoritative icon again instead of persisting a separate choice", async () => {
    expect(await getAppIconState()).toEqual({
      available: true,
      currentIcon: null,
    });
    native.getState.mockResolvedValue({
      available: true,
      currentIcon: "ZaymaxGraphite",
    });
    expect(await getAppIconState()).toEqual({
      available: true,
      currentIcon: "ZaymaxGraphite",
    });
    expect(native.changeIcon).not.toHaveBeenCalled();
    expect(native.requireModule).toHaveBeenCalledWith("ZaymaxAppIcons");
  });

  it.each(["web", "android"])(
    "does not pretend to change the icon on %s",
    async (platform) => {
      native.platform.OS = platform;
      expect(await changeAppIcon("ZaymaxGraphite")).toEqual({
        available: false,
        currentIcon: null,
        reason: "unsupported",
      });
      expect(native.requireModule).not.toHaveBeenCalled();
    },
  );

  it("reports an old build without the native module accurately", async () => {
    native.requireModule.mockReturnValue(null);
    expect(await changeAppIcon(null)).toEqual({
      available: false,
      currentIcon: null,
      reason: "missing-build",
    });
    expect(await getAppIconState()).toEqual({
      available: false,
      currentIcon: null,
      reason: "missing-build",
    });
  });

  it("handles absent or incomplete native bridges without a module-load crash", () => {
    native.requireModule.mockImplementation(() => {
      throw new Error("not installed");
    });
    expect(getZaymaxAppIconsModule()).toBeNull();
    native.requireModule.mockReturnValue({ getState: native.getState });
    expect(getZaymaxAppIconsModule()).toBeNull();
  });

  it("allows the known alternate names and null to restore the primary icon", async () => {
    for (const name of [
      "ZaymaxGraphite",
      "ZaymaxChampagne",
      "ZaymaxWordmarkCarbon",
      "ZaymaxWordmarkGold",
      null,
    ]) {
      expect(await changeAppIcon(name)).toEqual({
        available: true,
        currentIcon: name,
      });
    }
    expect(native.changeIcon).toHaveBeenLastCalledWith(null);
  });

  it.each(["", "AppIcon", "ZaymaxUnknown", "graphite", "../ZaymaxGraphite"])(
    "rejects an unknown icon %s before native work",
    async (name) => {
      await expect(changeAppIcon(name)).rejects.toThrow("ERR_ICON_UNKNOWN");
      expect(native.changeIcon).not.toHaveBeenCalled();
    },
  );

  it("waits for native completion and rejects a duplicate tap while pending", async () => {
    let complete!: (state: AppIconState) => void;
    native.changeIcon.mockImplementationOnce(
      () =>
        new Promise<AppIconState>((resolve) => {
          complete = resolve;
        }),
    );
    const finished = vi.fn();
    const pending = changeAppIcon("ZaymaxGraphite").then(finished);
    await Promise.resolve();
    expect(finished).not.toHaveBeenCalled();
    await expect(changeAppIcon("ZaymaxChampagne")).rejects.toThrow(
      "ERR_ICON_BUSY",
    );
    expect(native.changeIcon).toHaveBeenCalledTimes(1);
    complete({ available: true, currentIcon: "ZaymaxGraphite" });
    await pending;
    expect(finished).toHaveBeenCalledWith({
      available: true,
      currentIcon: "ZaymaxGraphite",
    });
  });

  it("does not report a failed native change as successful and allows retry", async () => {
    native.changeIcon.mockRejectedValueOnce(
      new Error("iOS rejected the change"),
    );
    await expect(changeAppIcon("ZaymaxGraphite")).rejects.toThrow(
      "iOS rejected",
    );
    expect(await changeAppIcon("ZaymaxChampagne")).toEqual({
      available: true,
      currentIcon: "ZaymaxChampagne",
    });
  });

  it("rejects a successful-looking response that still has the wrong icon", async () => {
    native.changeIcon.mockResolvedValueOnce({
      available: true,
      currentIcon: null,
    });
    await expect(changeAppIcon("ZaymaxGraphite")).rejects.toThrow(
      "ERR_ICON_UNCONFIRMED",
    );
    expect(await changeAppIcon(null)).toEqual({
      available: true,
      currentIcon: null,
    });
  });

  it("preserves an unavailable native state rather than inventing success", async () => {
    native.changeIcon.mockResolvedValue({
      available: false,
      currentIcon: "ZaymaxGraphite",
      reason: "missing-build",
    });
    expect(await changeAppIcon("ZaymaxChampagne")).toEqual({
      available: false,
      currentIcon: "ZaymaxGraphite",
      reason: "missing-build",
    });
  });
});
