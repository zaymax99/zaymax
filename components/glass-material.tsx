import { BlurView } from "expo-blur";
import { Platform, StyleSheet, View } from "react-native";

import { ZAYMAX_DESIGN } from "@/constants/zaymax-design";
import { GlassReflection } from "@/components/glass-reflection";
import { useGlassPreferences } from "@/lib/glass-preferences";

type GlassMaterialProps = {
  intensity?: number;
  radius?: number;
  raised?: boolean;
};

export function GlassMaterial({
  intensity = 26,
  radius = ZAYMAX_DESIGN.radius.card,
  raised = false,
}: GlassMaterialProps) {
  const { reduceTransparency, highContrast } = useGlassPreferences();
  const opaque = reduceTransparency || highContrast;
  return (
    <View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        {
          borderRadius: radius,
          borderCurve: "continuous",
          overflow: "hidden",
          // RN Web TextInputs are static elements. Keep blur behind them,
          // within their parent View's stacking context, not over their text.
          zIndex: Platform.OS === "web" ? -1 : undefined,
        },
      ]}
    >
      {!opaque && (
        <BlurView
          tint="systemUltraThinMaterialDark"
          intensity={intensity}
          experimentalBlurMethod={
            Platform.OS === "android" ? "dimezisBlurView" : "none"
          }
          style={StyleSheet.absoluteFill}
        />
      )}
      <View
        style={[
          StyleSheet.absoluteFill,
          {
            backgroundColor: opaque
              ? raised
                ? "#242427"
                : "#19191C"
              : raised
                ? ZAYMAX_DESIGN.colors.surfaceRaised
                : ZAYMAX_DESIGN.colors.surface,
          },
        ]}
      />
      {highContrast && (
        <View
          style={[
            StyleSheet.absoluteFill,
            {
              borderRadius: radius,
              borderCurve: "continuous",
              borderWidth: 1,
              borderColor: "#8E8E93",
            },
          ]}
        />
      )}
      {!opaque && (
        <GlassReflection
          height={raised ? 80 : 56}
          opacity={
            raised
              ? ZAYMAX_DESIGN.glass.raisedReflectionOpacity
              : ZAYMAX_DESIGN.glass.contentReflectionOpacity
          }
        />
      )}
    </View>
  );
}
