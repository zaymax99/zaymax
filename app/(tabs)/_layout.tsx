import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { Tabs } from "expo-router";
import { useEffect, useRef, type ComponentProps } from "react";
import {
  I18nManager,
  Platform,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { IconSymbol } from "@/components/ui/icon-symbol";
import { LiquidGlassSurface } from "@/components/liquid-glass-surface";
import { MotionPressable } from "@/components/motion-pressable";
import { usePop } from "@/components/motion-presets";
import { ZAYMAX_DESIGN } from "@/constants/zaymax-design";
import { useColors } from "@/hooks/use-colors";
import { useKeyboardState } from "@/hooks/use-keyboard-state";
import { hapticSelection } from "@/lib/haptics";
import { useLanguage } from "@/lib/i18n";
import { useGlassPreferences } from "@/lib/glass-preferences";
import {
  getTabBarLayout,
  getTabSelectionLayout,
  TAB_BAR_METRICS,
} from "@/lib/tab-bar-layout";

const TAB_ICONS: Record<string, ComponentProps<typeof IconSymbol>["name"]> = {
  index: "house.fill",
  reminders: "pencil",
};

function ZaymaxTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const { reduceMotion, highContrast } = useGlassPreferences();
  const colors = useColors("dark");
  const insets = useSafeAreaInsets();
  const { width: screenWidth, fontScale } = useWindowDimensions();
  const { isVisible: keyboardVisible } = useKeyboardState();
  const layout = getTabBarLayout({
    screenWidth,
    bottomInset: Platform.OS === "web" ? 0 : insets.bottom,
    leftInset: insets.left,
    rightInset: insets.right,
    fontScale,
  });
  const selection = getTabSelectionLayout({
    barWidth: layout.width,
    barHeight: layout.height,
    routeCount: state.routes.length,
    selectedIndex: state.index,
    isRTL: I18nManager.isRTL,
  });
  const selectionX = useSharedValue(selection.translateX);
  const previousSlotWidth = useRef(selection.width);
  const selectionStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: selectionX.value }],
  }));

  useEffect(() => {
    // Reflow immediately on rotation; only tab selection itself should glide.
    const resized = previousSlotWidth.current !== selection.width;
    previousSlotWidth.current = selection.width;
    cancelAnimation(selectionX);
    selectionX.value =
      reduceMotion || resized
        ? selection.translateX
        : withSpring(selection.translateX, ZAYMAX_DESIGN.motion.spring);
  }, [reduceMotion, selection.translateX, selection.width, selectionX]);

  useEffect(() => () => cancelAnimation(selectionX), [selectionX]);

  if (keyboardVisible) return null;

  return (
    <View style={[styles.barShell, layout]}>
      <LiquidGlassSurface radius={layout.height / 2} style={styles.barMaterial}>
        <View style={styles.selectionLayer} pointerEvents="none">
          <Animated.View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[
              styles.selectionPill,
              {
                width: selection.width,
                height: selection.height,
                left: selection.left,
                top: selection.top,
              },
              highContrast && {
                borderColor: colors.foreground,
                backgroundColor: "#3A3A3C",
              },
              selectionStyle,
            ]}
          />
        </View>
        <View
          role="tablist"
          style={[
            styles.tabRow,
            I18nManager.isRTL && { flexDirection: "row-reverse" },
          ]}
        >
          {state.routes.map((route, index) => {
            const { options } = descriptors[route.key];
            const focused = state.index === index;
            const label =
              typeof options.tabBarLabel === "string"
                ? options.tabBarLabel
                : typeof options.title === "string"
                  ? options.title
                  : route.name;
            const color = focused
              ? ZAYMAX_DESIGN.colors.accent
              : colors.muted;

            return (
              <MotionPressable
                accessibilityLabel={options.tabBarAccessibilityLabel ?? label}
                accessibilityRole="tab"
                accessibilityState={focused ? { selected: true } : {}}
                aria-selected={focused}
                testID={options.tabBarButtonTestID}
                key={route.key}
                onLongPress={() => {
                  navigation.emit({
                    type: "tabLongPress",
                    target: route.key,
                  });
                }}
                onPress={() => {
                  hapticSelection();
                  const event = navigation.emit({
                    type: "tabPress",
                    target: route.key,
                    canPreventDefault: true,
                  });

                  if (!focused && !event.defaultPrevented) {
                    navigation.navigate(route.name, route.params);
                  }
                }}
                style={styles.tabButton}
              >
                <TabIcon
                  focused={focused}
                  reduceMotion={reduceMotion}
                  color={color}
                  name={TAB_ICONS[route.name] ?? "circle.fill"}
                />
                <Text
                  numberOfLines={1}
                  maxFontSizeMultiplier={TAB_BAR_METRICS.maxFontScale}
                  style={[
                    styles.tabLabel,
                    { color },
                    focused && styles.tabLabelFocused,
                  ]}
                >
                  {label}
                </Text>
              </MotionPressable>
            );
          })}
        </View>
      </LiquidGlassSurface>
    </View>
  );
}

/** The selected tab's icon gives one small pulse as the pill arrives. */
function TabIcon({
  focused,
  reduceMotion,
  color,
  name,
}: {
  focused: boolean;
  reduceMotion: boolean;
  color: string;
  name: ComponentProps<typeof IconSymbol>["name"];
}) {
  const pop = usePop(focused, !reduceMotion);
  return (
    <Animated.View style={[styles.iconFrame, pop]}>
      <IconSymbol color={color} name={name} size={17} />
    </Animated.View>
  );
}

export default function TabLayout() {
  const { reduceMotion } = useGlassPreferences();
  const colors = useColors("dark");
  const { t } = useLanguage();

  return (
    <Tabs
      detachInactiveScreens={false}
      screenOptions={{
        // iOS native glass must not sit below a scene animated to opacity zero.
        animation: Platform.OS === "ios" || reduceMotion ? "none" : "fade",
        headerShown: false,
        lazy: false,
        sceneStyle: { backgroundColor: colors.background },
        tabBarHideOnKeyboard: true,
        transitionSpec: {
          animation: "timing",
          config: { duration: ZAYMAX_DESIGN.motion.quick },
        },
      }}
      tabBar={(props) => <ZaymaxTabBar {...props} />}
    >
      <Tabs.Screen name="index" options={{ title: t("Heute", "Today") }} />
      <Tabs.Screen
        name="reminders"
        options={{ title: t("Tagebuch", "Journal") }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  barShell: {
    position: "absolute",
    backgroundColor: "transparent",
    borderRadius: ZAYMAX_DESIGN.radius.round,
    borderCurve: "continuous",
    ...ZAYMAX_DESIGN.shadow,
  },
  barMaterial: {
    flex: 1,
  },
  selectionLayer: {
    ...StyleSheet.absoluteFillObject,
    ...Platform.select({
      web: { writingDirection: "ltr" as const },
      default: { direction: "ltr" as const },
    }),
  },
  selectionPill: {
    position: "absolute",
    borderRadius: ZAYMAX_DESIGN.radius.round,
    borderCurve: "continuous",
    backgroundColor: ZAYMAX_DESIGN.colors.accentSoft,
  },
  tabRow: {
    ...StyleSheet.absoluteFillObject,
    ...Platform.select({
      web: { writingDirection: "ltr" as const },
      default: { direction: "ltr" as const },
    }),
    flexDirection: "row",
    padding: TAB_BAR_METRICS.rowPadding,
  },
  tabButton: {
    flex: 1,
    minWidth: 0,
    alignItems: "center",
    justifyContent: "center",
    gap: TAB_BAR_METRICS.contentGap,
    borderRadius: ZAYMAX_DESIGN.radius.round,
    borderCurve: "continuous",
    paddingVertical: TAB_BAR_METRICS.buttonPadding,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "transparent",
  },
  iconFrame: {
    width: 28,
    height: TAB_BAR_METRICS.iconHeight,
    alignItems: "center",
    justifyContent: "center",
  },
  tabLabel: {
    width: "100%",
    textAlign: "center",
    fontSize: 11,
    lineHeight: TAB_BAR_METRICS.labelLineHeight,
    fontWeight: "500",
    letterSpacing: 0.1,
  },
  tabLabelFocused: {
    fontWeight: "600",
  },
});
