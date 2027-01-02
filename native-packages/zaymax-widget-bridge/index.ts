import { requireOptionalNativeModule, type NativeModule } from "expo";

export type ZaymaxWidgetBridgeModule = NativeModule & {
  setString(key: string, value: string, suiteName: string): boolean;
  getString(key: string, suiteName: string): string | null;
  reloadWidget(kind: string): void;
  // Workout Live Activity. Optional: binaries built before these were added
  // expose only the widget functions above.
  areWorkoutActivitiesEnabled?(): boolean;
  startWorkoutActivity?(
    payloadJson: string,
  ): Promise<"started" | "updated" | "disabled" | "unsupported">;
  updateWorkoutActivity?(
    sessionId: string,
    stateJson: string,
  ): Promise<"updated" | "missing" | "unsupported">;
  endWorkoutActivity?(sessionId: string | null): Promise<number>;
  // Apple Watch mirror. Optional on binaries built before Watch support.
  updateWatchWorkout?(payloadJson: string): void;
  endWatchWorkout?(): void;
};

export function getZaymaxWidgetBridge(): ZaymaxWidgetBridgeModule | null {
  return requireOptionalNativeModule<ZaymaxWidgetBridgeModule>(
    "ZaymaxWidgetBridge",
  );
}
