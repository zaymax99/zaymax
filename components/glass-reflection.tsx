import { useId } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";

import { ZAYMAX_DESIGN } from "@/constants/zaymax-design";

/** A faint light wash, with identical opacity on native and web. */
export function GlassReflection({
  height = 96,
  opacity = ZAYMAX_DESIGN.glass.reflectionOpacity,
}: {
  height?: number;
  opacity?: number;
}) {
  const gradientId = `glass-reflection-${useId().replace(/:/g, "")}`;
  const reflectionOpacity = Math.min(
    ZAYMAX_DESIGN.glass.reflectionOpacity,
    Math.max(0, Number.isFinite(opacity) ? opacity : 0),
  );

  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.reflection, { height }]}
    >
      <Svg
        width="100%"
        height="100%"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
      >
        <Defs>
          <RadialGradient id={gradientId} cx="50%" cy="0%" rx="64%" ry="100%">
            {/* Native SVG replaces stopColor's alpha with stopOpacity. Never
                encode transparency in rgba() here: it becomes opaque white. */}
            <Stop
              offset="0%"
              stopColor={ZAYMAX_DESIGN.colors.glassReflection}
              stopOpacity={reflectionOpacity}
            />
            <Stop
              offset="45%"
              stopColor={ZAYMAX_DESIGN.colors.glassReflection}
              stopOpacity={reflectionOpacity * 0.35}
            />
            <Stop
              offset="100%"
              stopColor={ZAYMAX_DESIGN.colors.glassReflection}
              stopOpacity={0}
            />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${gradientId})`} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  reflection: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
  },
});
