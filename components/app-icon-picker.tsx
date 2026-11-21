import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Image,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useIsFocused } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, { Easing, withTiming } from "react-native-reanimated";

import { GlassButton } from "@/components/glass-button";
import { GlassMaterial } from "@/components/glass-material";
import { MotionPressable } from "@/components/motion-pressable";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { ZAYMAX_DESIGN } from "@/constants/zaymax-design";
import { APP_ICON_OPTIONS } from "@/lib/app-icon-options";
import { changeAppIcon, getAppIconState } from "@/lib/app-icon-service";
import { useGlassPreferences } from "@/lib/glass-preferences";
import {
  hapticSelection,
  hapticSuccess,
  hapticTap,
  hapticWarning,
} from "@/lib/haptics";
import { useLanguage } from "@/lib/i18n";

type IconState = Awaited<ReturnType<typeof getAppIconState>>;

// Keep native Liquid Glass opaque; move it gently without fading its ancestor.
const enterIconSheet = () => {
  "worklet";
  return {
    initialValues: { transform: [{ translateY: 12 }] },
    animations: {
      transform: [
        {
          translateY: withTiming(0, {
            duration: 180,
            easing: Easing.out(Easing.cubic),
          }),
        },
      ],
    },
  };
};

export function AppIconPicker({
  onVisibilityChange,
  variant = "button",
}: {
  onVisibilityChange?: (visible: boolean) => void;
  /** "row" renders a full-width settings row instead of a round button. */
  variant?: "button" | "row";
}) {
  const { t } = useLanguage();
  const { reduceMotion } = useGlassPreferences();
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const [visible, setVisible] = useState(false);
  const [state, setState] = useState<IconState | null>(null);
  const [selection, setSelection] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [changed, setChanged] = useState(false);
  const [refreshNonce, setRefreshNonce] = useState(0);
  const pending = useRef(false);
  const mounted = useRef(true);
  const request = useRef(0);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      request.current += 1;
    };
  }, []);

  const close = useCallback(() => {
    request.current += 1;
    setVisible(false);
    onVisibilityChange?.(false);
  }, [onVisibilityChange]);

  useEffect(() => {
    if (!focused && visible) close();
  }, [focused, visible, close]);

  useEffect(() => {
    if (!visible) return;
    const refresh = async () => {
      if (pending.current) return;
      const token = ++request.current;
      try {
        const next = await getAppIconState();
        if (!mounted.current || token !== request.current) return;
        setState(next);
        setSelection(next.currentIcon);
        setError(false);
      } catch {
        if (mounted.current && token === request.current) {
          setState(null);
          setError(true);
        }
      }
    };
    void refresh();
    const subscription = AppState.addEventListener("change", (status) => {
      if (status === "active") void refresh();
    });
    return () => {
      request.current += 1;
      subscription.remove();
    };
  }, [visible, refreshNonce]);

  async function applySelection() {
    if (pending.current || !state?.available || selection === state.currentIcon)
      return;
    pending.current = true;
    setBusy(true);
    setError(false);
    setChanged(false);
    const token = ++request.current;
    try {
      const next = await changeAppIcon(selection);
      if (!mounted.current || token !== request.current) return;
      setState(next);
      if (!next.available || next.currentIcon !== selection) {
        setError(true);
        return;
      }
      setSelection(next.currentIcon);
      setChanged(true);
      hapticSuccess();
    } catch {
      if (mounted.current && token === request.current) {
        setError(true);
        hapticWarning();
      }
    } finally {
      pending.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  const unavailableMessage =
    Platform.OS !== "ios"
      ? t(
          "Hier kannst du die Icons ansehen. Wechseln kannst du sie in der iPhone-App.",
          "Preview the icons here. You can change them in the iPhone app.",
          "Tutaj możesz obejrzeć ikony. Zmienisz je w aplikacji na iPhonie.",
        )
      : state?.reason === "missing-build"
        ? t(
            "Die Icon-Auswahl benötigt den neuen iPhone-Build. Dein jetziges Icon bleibt unverändert.",
            "Changing icons requires the new iPhone build. Your current icon stays unchanged.",
            "Zmiana ikony wymaga nowej wersji aplikacji na iPhone’a. Obecna ikona pozostaje bez zmian.",
          )
        : t(
            "Auf diesem Gerät ist der Icon-Wechsel momentan nicht verfügbar.",
            "Changing icons is currently unavailable on this device.",
            "Zmiana ikony jest obecnie niedostępna na tym urządzeniu.",
          );

  return (
    <>
      {variant === "row" ? (
        <MotionPressable
          testID="app-icon-row"
          accessibilityRole="button"
          disabled={busy}
          accessibilityLabel={t(
            "App-Icon auswählen",
            "Choose app icon",
            "Wybierz ikonę aplikacji",
          )}
          onPress={() => {
            hapticTap();
            setState(null);
            setError(false);
            setChanged(false);
            setVisible(true);
            onVisibilityChange?.(true);
          }}
          style={({ pressed }) => ({
            minHeight: 48,
            marginTop: 8,
            flexDirection: "row",
            alignItems: "center",
            gap: 10,
            opacity: busy ? 0.4 : pressed ? 0.6 : 1,
          })}
        >
          <IconSymbol
            name="square.grid.2x2"
            size={19}
            color={ZAYMAX_DESIGN.colors.accent}
          />
          <Text
            style={{
              ...ZAYMAX_DESIGN.typography.body,
              color: "#F2F3F4",
              flex: 1,
            }}
          >
            {t("App-Icon ändern", "Change app icon", "Zmień ikonę aplikacji")}
          </Text>
          <IconSymbol
            name="chevron.right"
            size={14}
            color={ZAYMAX_DESIGN.colors.muted}
          />
        </MotionPressable>
      ) : (
      <GlassButton
        disabled={busy}
        accessibilityLabel={t(
          "App-Icon auswählen",
          "Choose app icon",
          "Wybierz ikonę aplikacji",
        )}
        accessibilityHint={t(
          "Öffnet die Icon-Auswahl.",
          "Opens the icon collection.",
          "Otwiera wybór ikon.",
        )}
        onPress={() => {
          hapticTap();
          setState(null);
          setError(false);
          setChanged(false);
          setVisible(true);
          onVisibilityChange?.(true);
        }}
        style={{ width: 44, height: 44 }}
        surfaceStyle={{ width: 44, height: 44 }}
      >
        <IconSymbol
          name="square.grid.2x2"
          size={21}
          color={ZAYMAX_DESIGN.colors.action}
        />
      </GlassButton>
      )}

      <Modal
        visible={visible}
        transparent
        animationType="none"
        onRequestClose={close}
        statusBarTranslucent
      >
        <View style={styles.overlay}>
          <MotionPressable
            accessibilityRole="button"
            accessibilityLabel={t("Schließen", "Close", "Zamknij")}
            onPress={close}
            style={StyleSheet.absoluteFill}
          />
          <Animated.View
            testID="app-icon-sheet"
            accessibilityViewIsModal
            entering={reduceMotion ? undefined : enterIconSheet}
            style={[
              styles.sheet,
              {
                marginTop: insets.top + 16,
                marginBottom: Math.max(insets.bottom, 12),
              },
            ]}
          >
            <GlassMaterial raised intensity={45} radius={28} />
            <ScrollView
              bounces={false}
              showsVerticalScrollIndicator={false}
              style={styles.scroll}
              contentContainerStyle={styles.content}
            >
              <View style={styles.sheetHeading}>
                <View style={styles.header}>
                  <View style={styles.headerCopy}>
                    <Text style={styles.eyebrow}>Zaymax</Text>
                    <Text style={styles.title}>
                      {t("Dein App-Icon", "Your app icon", "Twoja ikona")}
                    </Text>
                  </View>
                  <GlassButton
                    onPress={close}
                    accessibilityLabel={t("Schließen", "Close", "Zamknij")}
                    style={{ width: 44, height: 44 }}
                  >
                    <IconSymbol
                      name="xmark"
                      size={20}
                      color={ZAYMAX_DESIGN.colors.action}
                    />
                  </GlassButton>
                </View>
                <Text style={styles.subtitle}>
                  {t(
                    "Dein Stil. Dein Homescreen.",
                    "Your style. Your Home Screen.",
                    "Twój styl. Twój ekran główny.",
                  )}
                </Text>
              </View>
              <View style={styles.grid}>
                {APP_ICON_OPTIONS.map((option) => {
                  const selected = selection === option.nativeName;
                  const current =
                    !!state?.available &&
                    state.currentIcon === option.nativeName;
                  return (
                    <MotionPressable
                      key={option.id}
                      accessibilityRole="radio"
                      accessibilityLabel={t(...option.title)}
                      accessibilityState={{
                        checked: selected,
                        disabled: busy || !state,
                      }}
                      disabled={busy || !state}
                      aria-checked={selected}
                      onPress={() => {
                        hapticSelection();
                        setSelection(option.nativeName);
                        setChanged(false);
                        setError(false);
                      }}
                      style={[
                        styles.option,
                        option.id === "default" && styles.originalOption,
                        selected && styles.optionSelected,
                      ]}
                    >
                      <Image
                        source={option.source}
                        style={[
                          styles.preview,
                          option.id === "default" && styles.originalPreview,
                        ]}
                        accessibilityIgnoresInvertColors
                      />
                      <View
                        style={
                          option.id === "default"
                            ? styles.originalLabel
                            : styles.optionLabel
                        }
                      >
                        <Text
                          style={[
                            styles.optionTitle,
                            option.id === "default" && { marginTop: 0 },
                          ]}
                        >
                          {t(...option.title)}
                        </Text>
                        <View style={styles.optionStatus}>
                          {current ? (
                            <IconSymbol
                              name="checkmark.circle.fill"
                              size={13}
                              color={ZAYMAX_DESIGN.colors.success}
                            />
                          ) : null}
                          <Text style={styles.caption}>
                            {current
                              ? t("Aktiv", "Active", "Aktywna")
                              : selected
                                ? t("Ausgewählt", "Selected", "Wybrana")
                                : " "}
                          </Text>
                        </View>
                      </View>
                    </MotionPressable>
                  );
                })}
              </View>

              {!state && !error ? (
                <ActivityIndicator
                  color={ZAYMAX_DESIGN.colors.action}
                  style={{ marginTop: 16 }}
                />
              ) : null}
              {state && !state.available ? (
                <Text style={styles.notice}>{unavailableMessage}</Text>
              ) : null}
              {error ? (
                <Text
                  accessibilityRole="alert"
                  style={[
                    styles.notice,
                    { color: ZAYMAX_DESIGN.colors.danger },
                  ]}
                >
                  {t(
                    "Das Icon konnte nicht geladen oder geändert werden. Bitte versuche es erneut.",
                    "The icon could not be loaded or changed. Please try again.",
                    "Nie udało się wczytać lub zmienić ikony. Spróbuj ponownie.",
                  )}
                </Text>
              ) : null}
              {error ? (
                <GlassButton
                  disabled={busy}
                  onPress={() => {
                    setError(false);
                    setState(null);
                    setRefreshNonce((value) => value + 1);
                  }}
                  style={{ marginTop: 10 }}
                >
                  <Text style={styles.applyText}>
                    {t("Erneut prüfen", "Try again", "Spróbuj ponownie")}
                  </Text>
                </GlassButton>
              ) : null}
              {changed ? (
                <Text accessibilityLiveRegion="polite" style={styles.notice}>
                  {t(
                    "Dein App-Icon wurde geändert.",
                    "Your app icon has been changed.",
                    "Ikona aplikacji została zmieniona.",
                  )}
                </Text>
              ) : null}

              <GlassButton
                disabled={
                  !state?.available || busy || selection === state.currentIcon
                }
                onPress={() => void applySelection()}
                accessibilityState={{ busy }}
                style={{ marginTop: 16 }}
                surfaceStyle={{ minHeight: 48, paddingHorizontal: 16, gap: 8 }}
              >
                {busy ? (
                  <ActivityIndicator
                    size="small"
                    color={ZAYMAX_DESIGN.colors.action}
                  />
                ) : null}
                <Text style={styles.applyText}>
                  {busy
                    ? t("Wird geändert …", "Changing …", "Zmienianie …")
                    : state?.available && selection === state.currentIcon
                      ? t("Aktuelles Icon", "Current icon", "Obecna ikona")
                      : t("Icon verwenden", "Use icon", "Użyj ikony")}
                </Text>
              </GlassButton>
            </ScrollView>
          </Animated.View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    paddingHorizontal: 16,
    justifyContent: "flex-end",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.65)",
  },
  sheet: {
    width: "100%",
    maxWidth: 420,
    maxHeight: "90%",
    borderRadius: 28,
    borderCurve: "continuous",
    overflow: "hidden",
    borderWidth: 1,
    borderColor: ZAYMAX_DESIGN.colors.border,
    backgroundColor: ZAYMAX_DESIGN.colors.background,
  },
  sheetHeading: { paddingTop: 20 },
  scroll: { flexShrink: 1, minHeight: 0 },
  content: { paddingHorizontal: 20, paddingBottom: 20 },
  header: { flexDirection: "row", alignItems: "center", gap: 12 },
  headerCopy: { flex: 1, minWidth: 0 },
  eyebrow: {
    ...ZAYMAX_DESIGN.typography.eyebrow,
    color: ZAYMAX_DESIGN.colors.muted,
  },
  title: {
    ...ZAYMAX_DESIGN.typography.sectionTitle,
    color: ZAYMAX_DESIGN.colors.action,
    marginTop: 5,
  },
  subtitle: {
    ...ZAYMAX_DESIGN.typography.body,
    color: ZAYMAX_DESIGN.colors.muted,
    marginTop: 8,
    marginBottom: 18,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 10,
  },
  option: {
    width: "48%",
    alignItems: "center",
    padding: 12,
    borderRadius: 22,
    borderCurve: "continuous",
    borderWidth: 1,
    borderColor: ZAYMAX_DESIGN.colors.border,
    backgroundColor: "rgba(255,255,255,0.025)",
  },
  optionSelected: {
    borderColor: "rgba(255,255,255,0.42)",
    backgroundColor: "rgba(255,255,255,0.055)",
  },
  preview: {
    width: 60,
    height: 60,
    borderRadius: 14,
    borderCurve: "continuous",
  },
  originalOption: {
    width: "100%",
    flexDirection: "row",
    gap: 12,
    paddingVertical: 10,
  },
  originalPreview: { width: 44, height: 44, borderRadius: 10 },
  originalLabel: { alignItems: "flex-start", flex: 1, minWidth: 0 },
  optionLabel: { alignItems: "center", width: "100%", minWidth: 0 },
  optionTitle: {
    ...ZAYMAX_DESIGN.typography.caption,
    color: ZAYMAX_DESIGN.colors.action,
    textAlign: "center",
    flexShrink: 1,
    marginTop: 9,
  },
  optionStatus: {
    flexDirection: "row",
    gap: 4,
    alignItems: "center",
    marginTop: 3,
    maxWidth: "100%",
  },
  caption: {
    fontSize: 11,
    lineHeight: 15,
    color: ZAYMAX_DESIGN.colors.muted,
    flexShrink: 1,
    textAlign: "center",
  },
  notice: {
    ...ZAYMAX_DESIGN.typography.caption,
    color: ZAYMAX_DESIGN.colors.muted,
    marginTop: 14,
    textAlign: "center",
  },
  applyText: {
    ...ZAYMAX_DESIGN.typography.button,
    color: ZAYMAX_DESIGN.colors.action,
    textAlign: "center",
    flexShrink: 1,
  },
});
