import {
  Image,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { ZAYMAX_DESIGN } from "@/constants/zaymax-design";

const symbol = require("../assets/images/zaymax-symbol.png");

type GoldAccentProps = {
  variant?: "line" | "dot";
  style?: StyleProp<ViewStyle>;
};

/** The former line is now the supplied logo; status dots stay unchanged. */
export function GoldAccent({ variant = "line", style }: GoldAccentProps) {
  return (
    <View
      accessible={false}
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={[
        styles.accent,
        style,
        variant === "dot" ? styles.dot : styles.symbol,
      ]}
    >
      {variant !== "dot" ? (
        <Image
          source={symbol}
          resizeMode="contain"
          accessible={false}
          aria-hidden
          style={styles.symbolImage}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  accent: {
    flexShrink: 0,
    opacity: 0.85,
    alignItems: "center",
    justifyContent: "center",
  },
  symbol: { width: 20, height: 14, backgroundColor: "transparent" },
  symbolImage: {
    width: 20,
    height: 14,
    tintColor: ZAYMAX_DESIGN.colors.gold,
  },
  dot: {
    width: 4,
    height: 4,
    borderRadius: 999,
    backgroundColor: ZAYMAX_DESIGN.colors.gold,
  },
});
