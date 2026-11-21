import { requireOptionalNativeModule } from "expo";
import { BlurView } from "expo-blur";
import { Platform, StyleSheet, View, type ViewProps } from "react-native";

import { ZAYMAX_DESIGN } from "@/constants/zaymax-design";
import { useGlassPreferences } from "@/lib/glass-preferences";
import { loadSupportedGlass } from "@/lib/liquid-glass";

const nativeGlass = loadSupportedGlass(Platform.OS, () => {
  const nativeModule = requireOptionalNativeModule<{
    isLiquidGlassAvailable: boolean;
    isGlassEffectAPIAvailable: boolean;
  }>("ExpoGlassEffect");
  if (
    !nativeModule?.isLiquidGlassAvailable ||
    !nativeModule.isGlassEffectAPIAvailable
  ) {
    return null;
  }
  // Keep the native view registration out of old binaries and web rendering.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require("expo-glass-effect") as typeof import("expo-glass-effect");
});

const GLASS_TINT = "rgba(17, 18, 20, 0.38)";

type LiquidGlassSurfaceProps = ViewProps & {
  radius?: number;
  isInteractive?: boolean;
};

/** Matches the material actually rendered, including accessibility fallbacks. */
export function useNativeGlassEnabled() {
  const { reduceTransparency, highContrast } = useGlassPreferences();
  return !!nativeGlass?.GlassView && !reduceTransparency && !highContrast;
}

/** One native effect container for adjacent controls, not another glass layer. */
export function GlassControlGroup({ children, ...props }: ViewProps) {
  const enabled = useNativeGlassEnabled();
  const NativeContainer = nativeGlass?.GlassContainer;
  if (enabled && NativeContainer) {
    return (
      <NativeContainer {...props} spacing={4}>
        {children}
      </NativeContainer>
    );
  }
  return <View {...props}>{children}</View>;
}

/** Navigation/control material. Content cards continue to use GlassMaterial. */
export function LiquidGlassSurface({
  children,
  radius = ZAYMAX_DESIGN.radius.round,
  isInteractive = false,
  style,
  ...props
}: LiquidGlassSurfaceProps) {
  const { reduceTransparency, highContrast, reduceMotion } =
    useGlassPreferences();
  const opaque = reduceTransparency || highContrast;
  const NativeGlassView = nativeGlass?.GlassView;

  if (NativeGlassView && !opaque) {
    return (
      <NativeGlassView
        {...props}
        glassEffectStyle="regular"
        colorScheme="dark"
        // A quiet smoke tint tones the native glass down so it sits calmly
        // on the dark background instead of sparkling.
        tintColor={GLASS_TINT}
        isInteractive={isInteractive && !reduceMotion}
        style={[{ borderRadius: radius, borderCurve: "continuous" }, style]}
      >
        {children}
      </NativeGlassView>
    );
  }

  return (
    <View
      {...props}
      style={[{ borderRadius: radius, borderCurve: "continuous" }, style]}
    >
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[
          styles.fallback,
          {
            borderRadius: radius,
            borderCurve: "continuous",
            borderColor: highContrast
              ? "#8E8E93"
              : ZAYMAX_DESIGN.colors.border,
            backgroundColor: opaque ? "#222225" : "transparent",
          },
        ]}
      >
        {!opaque && (
          <>
            {/* Frosted material: blur what scrolls beneath, then a light
                smoke so labels stay legible over bright content. */}
            <BlurView
              tint="systemChromeMaterialDark"
              intensity={36}
              experimentalBlurMethod={
                Platform.OS === "android" ? "dimezisBlurView" : "none"
              }
              style={StyleSheet.absoluteFill}
            />
            <View style={[StyleSheet.absoluteFill, styles.smoke]} />
          </>
        )}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  fallback: {
    ...StyleSheet.absoluteFillObject,
    overflow: "hidden",
    borderWidth: StyleSheet.hairlineWidth,
  },
  smoke: { backgroundColor: "rgba(27, 29, 32, 0.58)" },
});
