import type { ReactNode } from "react";
import {
  StyleSheet,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import {
  LiquidGlassSurface,
  useNativeGlassEnabled,
} from "@/components/liquid-glass-surface";
import { MotionPressable } from "@/components/motion-pressable";
import { ZAYMAX_DESIGN } from "@/constants/zaymax-design";

type GlassButtonProps = Omit<PressableProps, "style" | "children"> & {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  surfaceStyle?: StyleProp<ViewStyle>;
  radius?: number;
};

export function GlassButton({
  children,
  style,
  surfaceStyle,
  radius = ZAYMAX_DESIGN.radius.round,
  disabled,
  accessibilityState,
  ...props
}: GlassButtonProps) {
  const nativeGlassEnabled = useNativeGlassEnabled();
  return (
    <MotionPressable
      accessibilityRole="button"
      {...props}
      disabled={disabled}
      animatePress={!nativeGlassEnabled}
      accessibilityState={{ ...accessibilityState, disabled: !!disabled }}
      style={[{ borderRadius: radius }, style, disabled && { opacity: 0.45 }]}
    >
      <LiquidGlassSurface
        isInteractive={!disabled}
        radius={radius}
        style={[styles.content, surfaceStyle]}
      >
        {children}
      </LiquidGlassSurface>
    </MotionPressable>
  );
}

const styles = StyleSheet.create({
  content: {
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
  },
});
