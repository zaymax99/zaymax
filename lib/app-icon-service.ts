import { Platform } from "react-native";

import catalog from "../assets/app-icons/catalog.json";
import {
  getZaymaxAppIconsModule,
  type AppIconState,
} from "../native-packages/zaymax-app-icons";

export type { AppIconState } from "../native-packages/zaymax-app-icons";

let changing = false;

export async function getAppIconState(): Promise<AppIconState> {
  if (Platform.OS !== "ios") {
    return { available: false, currentIcon: null, reason: "unsupported" };
  }
  const module = getZaymaxAppIconsModule();
  if (!module) {
    return { available: false, currentIcon: null, reason: "missing-build" };
  }
  return module.getState();
}

export async function changeAppIcon(
  nativeName: string | null,
): Promise<AppIconState> {
  if (
    nativeName !== null &&
    !catalog.alternates.some((icon) => icon.nativeName === nativeName)
  ) {
    throw new Error("ERR_ICON_UNKNOWN");
  }
  if (changing) throw new Error("ERR_ICON_BUSY");
  if (Platform.OS !== "ios") return getAppIconState();
  const module = getZaymaxAppIconsModule();
  if (!module)
    return { available: false, currentIcon: null, reason: "missing-build" };

  changing = true;
  try {
    // Resolve only after UIKit completes, never optimistically persist a choice.
    const state = await module.changeIcon(nativeName);
    if (state.available && state.currentIcon !== nativeName) {
      throw new Error("ERR_ICON_UNCONFIRMED");
    }
    return state;
  } finally {
    changing = false;
  }
}
