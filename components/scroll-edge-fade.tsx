import { useId } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";

import { ZAYMAX_DESIGN } from "@/constants/zaymax-design";

/**
 * Apple-style scroll edge effect: content scrolling under floating glass
 * controls softly dissolves into the background instead of being cut off.
 * Place it as the first child of a floating (sticky) header.
 */
export function ScrollEdgeFade({ extendTop = 64 }: { extendTop?: number }) {
  const id = `zaymax-edge-${useId().replace(/:/g, "")}`;
  const color = ZAYMAX_DESIGN.colors.background;
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.fade, { top: -extendTop }]}
    >
      <Svg width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={id} x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor={color} stopOpacity={1} />
            <Stop offset="62%" stopColor={color} stopOpacity={0.92} />
            <Stop offset="100%" stopColor={color} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  fade: {
    position: "absolute",
    left: -20,
    right: -20,
    bottom: -18,
  },
});
