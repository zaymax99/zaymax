import { requireOptionalNativeModule, type NativeModule } from "expo";

export type AppIconState = {
  available: boolean;
  currentIcon: string | null;
  reason?: "unsupported" | "missing-build";
};

type ZaymaxAppIconsModule = NativeModule & {
  getState(): Promise<AppIconState>;
  changeIcon(nativeName: string | null): Promise<AppIconState>;
};

export function getZaymaxAppIconsModule(): ZaymaxAppIconsModule | null {
  try {
    const module =
      requireOptionalNativeModule<ZaymaxAppIconsModule>("ZaymaxAppIcons");
    return module &&
      typeof module.getState === "function" &&
      typeof module.changeIcon === "function"
      ? module
      : null;
  } catch {
    return null;
  }
}
