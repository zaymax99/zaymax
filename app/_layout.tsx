import "@/global.css";
import {
  DarkTheme,
  ThemeProvider as NavigationThemeProvider,
} from "@react-navigation/native";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useMemo, useRef } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import "react-native-reanimated";
import "@/lib/_core/nativewind-pressable";
import { ThemeProvider } from "@/lib/theme-provider";
import { LanguageProvider } from "@/lib/i18n";
import { GlassPreferencesProvider } from "@/lib/glass-preferences";
import { KeyboardDismissButton } from "@/components/keyboard-dismiss-button";
import { AppExperienceOverlay } from "@/components/app-experience-overlay";
import { StartupExperience } from "@/components/startup-experience";
import { WebAlertHost } from "@/components/web-alert-host";
import { ZAYMAX_DESIGN } from "@/constants/zaymax-design";
import { clearRetiredHealthPreferences } from "@/lib/retired-health-preferences";
import {
  configureLockScreenReminderHandler,
  dismissAllLockScreenReminders,
} from "@/lib/lock-screen-reminders";
import {
  SafeAreaProvider,
  initialWindowMetrics,
} from "react-native-safe-area-context";

const APP_BACKGROUND = ZAYMAX_DESIGN.colors.background;
const NAVIGATION_THEME = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: ZAYMAX_DESIGN.colors.action,
    background: APP_BACKGROUND,
    card: ZAYMAX_DESIGN.colors.surface,
    text: ZAYMAX_DESIGN.colors.action,
    border: ZAYMAX_DESIGN.colors.border,
    notification: ZAYMAX_DESIGN.colors.action,
  },
};

export const unstable_settings = {
  anchor: "(tabs)",
};

export default function RootLayout() {
  // Include provider hydration (not just the logo component) in the intro budget.
  const startupStartedAt = useRef(Date.now());
  useEffect(() => {
    configureLockScreenReminderHandler();
    // One-release migration: remove journal notifications created by older
    // builds now that notes use the dedicated Lock Screen widget.
    void dismissAllLockScreenReminders().catch(() => undefined);
    // A failed best-effort cleanup must never block startup or training. These
    // retired preferences are also excluded when importing/exporting backups.
    void clearRetiredHealthPreferences().catch(() => undefined);
  }, []);

  const providerInitialMetrics = useMemo(() => {
    if (!initialWindowMetrics) return undefined;
    return {
      ...initialWindowMetrics,
      insets: {
        ...initialWindowMetrics.insets,
        top: Math.max(initialWindowMetrics.insets.top, 16),
        bottom: Math.max(initialWindowMetrics.insets.bottom, 12),
      },
    };
  }, []);

  const content = (
    <GestureHandlerRootView
      style={{ flex: 1, backgroundColor: APP_BACKGROUND }}
    >
      <NavigationThemeProvider value={NAVIGATION_THEME}>
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: APP_BACKGROUND },
          }}
        >
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="workout/active/[id]" dangerouslySingular />
          <Stack.Screen name="privacy" />
        </Stack>
        <KeyboardDismissButton />
        <AppExperienceOverlay />
        <StartupExperience startedAtMs={startupStartedAt.current} />
        <WebAlertHost />
        <StatusBar style="light" backgroundColor={APP_BACKGROUND} />
      </NavigationThemeProvider>
    </GestureHandlerRootView>
  );

  return (
    <ThemeProvider>
      <LanguageProvider>
        <GlassPreferencesProvider>
          <SafeAreaProvider initialMetrics={providerInitialMetrics}>
            {content}
          </SafeAreaProvider>
        </GlassPreferencesProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}
