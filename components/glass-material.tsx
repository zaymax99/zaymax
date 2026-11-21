import { Platform, StyleSheet, View } from "react-native";

import { ZAYMAX_DESIGN } from "@/constants/zaymax-design";
import { useGlassPreferences } from "@/lib/glass-preferences";

type GlassMaterialProps = {
  /** Kept for API compatibility; the Fokus surfaces are flat and opaque. */
  intensity?: number;
  radius?: number;
  raised?: boolean;
};

/**
 * Background layer for cards. Historically a blurred "liquid glass" material;
 * the Fokus redesign uses a calm, flat, opaque surface instead so content
 * reads instantly and nothing shimmers behind text.
 */
export function GlassMaterial({
  radius = ZAYMAX_DESIGN.radius.card,
  raised = false,
}: GlassMaterialProps) {
  const { highContrast } = useGlassPreferences();
  return (
    <View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        {
          borderRadius: radius,
          borderCurve: "continuous",
          overflow: "hidden",
          // RN Web TextInputs are static elements. Keep the fill behind them,
          // within their parent View's stacking context, not over their text.
          zIndex: Platform.OS === "web" ? -1 : undefined,
          backgroundColor: raised
            ? ZAYMAX_DESIGN.colors.surfaceRaised
            : ZAYMAX_DESIGN.colors.surface,
        },
        highContrast && { borderWidth: 1, borderColor: "#8E8E93" },
      ]}
    />
  );
}
