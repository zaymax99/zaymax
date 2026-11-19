import { Platform } from "react-native";

import { getZaymaxWidgetBridge } from "@/native-packages/zaymax-widget-bridge";

export const ZAYMAX_APP_GROUP = "group.com.app.zaymax";
export const ZAYMAX_NOTE_WIDGET_KIND = "ZaymaxPinnedNote";

const PINNED_NOTE_KEY = "zaymax.widget.pinned-note";
const EMPTY_NOTE_LABEL_KEY = "zaymax.widget.empty-label";

export type LockScreenWidgetUpdateStatus =
  | "updated"
  | "unsupported"
  | "requires-native-build"
  | "storage-unavailable";

export async function updatePinnedNoteWidget(
  note: string | undefined,
  emptyLabel: string,
): Promise<LockScreenWidgetUpdateStatus> {
  if (Platform.OS !== "ios") return "unsupported";

  try {
    const bridge = getZaymaxWidgetBridge();
    if (!bridge) return "requires-native-build";

    // Preserve the last complete payload if only one native write succeeds.
    // App pin state is committed only after this helper reports success.
    const previousNote =
      bridge.getString(PINNED_NOTE_KEY, ZAYMAX_APP_GROUP) ?? "";
    const previousLabel =
      bridge.getString(EMPTY_NOTE_LABEL_KEY, ZAYMAX_APP_GROUP) ?? emptyLabel;
    const value = note?.trim() ?? "";
    try {
      const wroteNote = bridge.setString(
        PINNED_NOTE_KEY,
        value,
        ZAYMAX_APP_GROUP,
      );
      const wroteLabel = bridge.setString(
        EMPTY_NOTE_LABEL_KEY,
        emptyLabel,
        ZAYMAX_APP_GROUP,
      );
      const storedValue = bridge.getString(PINNED_NOTE_KEY, ZAYMAX_APP_GROUP);
      const storedLabel = bridge.getString(
        EMPTY_NOTE_LABEL_KEY,
        ZAYMAX_APP_GROUP,
      );

      if (
        !wroteNote ||
        !wroteLabel ||
        storedValue !== value ||
        storedLabel !== emptyLabel
      ) {
        throw new Error("Incomplete widget payload");
      }

      bridge.reloadWidget(ZAYMAX_NOTE_WIDGET_KIND);
      return "updated";
    } catch {
      // Best effort: storage itself can be unavailable. Do not let rollback
      // failures turn a handled native error into a rejected journal operation.
      try {
        bridge.setString(PINNED_NOTE_KEY, previousNote, ZAYMAX_APP_GROUP);
        bridge.setString(EMPTY_NOTE_LABEL_KEY, previousLabel, ZAYMAX_APP_GROUP);
        bridge.reloadWidget(ZAYMAX_NOTE_WIDGET_KIND);
      } catch {}
      return "storage-unavailable";
    }
  } catch {
    return "storage-unavailable";
  }
}
