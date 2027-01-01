import { useCallback, useRef, useState } from "react";
import {
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useFocusEffect, useRouter, type Href } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Alert } from "@/lib/app-alert";

import { GlassButton } from "@/components/glass-button";
import { ScreenContainer } from "@/components/screen-container";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { MotionPressable } from "@/components/motion-pressable";
import { AppIconPicker } from "@/components/app-icon-picker";
import { ZAYMAX_DESIGN } from "@/constants/zaymax-design";
import {
  LANGUAGE_STORAGE_KEY,
  useLanguage,
  type AppLanguage,
} from "@/lib/i18n";
import { type AppSettings, type WeightUnit } from "@/lib/workouts";
import {
  normalizeProgression,
  type ProgressionSettings,
} from "@/lib/smart-progression";
import {
  normalizeFeedbackSettings,
  type FeedbackSettings,
  type SoundTheme,
} from "@/lib/feedback-settings";
import { playAppSound, stopAppSounds } from "@/lib/app-sounds";
import {
  requestRestTimerNotificationPermission,
  updateRestTimerFeedbackSettings,
} from "@/lib/rest-timer-notifications";
import {
  getSettingsDataGeneration,
  refreshSettingsInOrder,
  runSettingsUpdate,
  updateSettings,
  updateSettingsIfCurrent,
} from "@/lib/settings-updates";
import { useColors } from "@/hooks/use-colors";
import {
  hapticAction,
  hapticSuccess,
  hapticTap,
  hapticWarning,
  refreshHapticsSetting,
  setHapticsEnabled,
} from "@/lib/haptics";
import {
  cleanupInternalBackupFiles,
  createBackup,
  createBackupSnapshot,
  pickBackup,
  restoreBackup,
} from "@/lib/backup";
import { dismissAllLockScreenReminders } from "@/lib/lock-screen-reminders";
import { updatePinnedNoteWidget } from "@/lib/lock-screen-widget";
import { clearStreakWidget } from "@/lib/streak-widget";
import { getPinnedLockScreenReminder, loadReminders } from "@/lib/reminders";
import { runJournalTask } from "@/lib/journal-tasks";
import { runLocalDataTask } from "@/lib/local-data-operations";

const restOptions = [30, 60, 90, 120, 180];
const languageOptions: {
  value: AppLanguage;
  label: string;
  accessibilityLabel: string;
}[] = [
  { value: "de", label: "Deutsch", accessibilityLabel: "Deutsch" },
  { value: "en", label: "English", accessibilityLabel: "English" },
  { value: "pl", label: "Polski", accessibilityLabel: "Polski" },
];

function formatRest(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")} min`;
}

function widgetEmptyLabel(language: AppLanguage) {
  if (language === "de") return "Notiz in Zaymax auswählen";
  if (language === "pl") return "Wybierz notatkę w Zaymax";
  return "Select a note in Zaymax";
}

export default function SettingsScreen() {
  const colors = useColors("dark");
  const router = useRouter();
  const { language, setLanguage, applyStoredLanguage, t } = useLanguage();
  const { fontScale } = useWindowDimensions();
  const [restSeconds, setRestSeconds] = useState(90);
  const [weightUnit, setWeightUnit] = useState<WeightUnit>("kg");
  const [feedbackSettings, setFeedbackSettings] = useState(() => ({
    ...normalizeFeedbackSettings(),
    smartProgression: normalizeProgression(),
  }));
  const progressionSettings = normalizeProgression(
    feedbackSettings.smartProgression,
  );
  const [backupBusy, setBackupBusy] = useState(false);
  const backupBusyRef = useRef(false);
  const settingsFocusedRef = useRef(true);
  const settingsFocusRevisionRef = useRef(0);
  const settingsSnapshotGenerationRef = useRef<number | null>(null);
  const [settingsReady, setSettingsReady] = useState(false);
  const backgroundPermissionRequestRef = useRef(0);
  const backgroundPermissionPendingRef = useRef(false);
  const [backgroundPermissionPending, setBackgroundPermissionPending] =
    useState(false);
  const feedbackWritePendingRef = useRef(false);
  const [feedbackWritePending, setFeedbackWritePending] = useState(false);
  const showSettingsSaveErrorRef = useRef(showSettingsSaveError);
  // Keep localized errors current without restarting the focus read on render.
  showSettingsSaveErrorRef.current = showSettingsSaveError;

  function setDataOperationBusy(busy: boolean) {
    backupBusyRef.current = busy;
    setBackupBusy(busy);
  }

  useFocusEffect(
    useCallback(() => {
      let focused = true;
      settingsFocusedRef.current = true;
      settingsFocusRevisionRef.current += 1;
      backgroundPermissionPendingRef.current = false;
      setBackgroundPermissionPending(false);
      function refresh() {
        if (!focused) return;
        settingsSnapshotGenerationRef.current = null;
        setSettingsReady(false);
        void refreshSettingsInOrder(
          (settings, generation) => {
            settingsSnapshotGenerationRef.current = generation;
            setRestSeconds(settings.restSeconds);
            setWeightUnit(settings.weightUnit);
            const feedback = normalizeFeedbackSettings(settings);
            setFeedbackSettings({
              ...feedback,
              smartProgression: normalizeProgression(settings.smartProgression),
            });
            setHapticsEnabled(feedback.hapticsEnabled);
            setSettingsReady(true);
          },
          () => focused,
        ).catch(() => {
          if (focused) showSettingsSaveErrorRef.current(refresh);
        });
      }
      refresh();
      return () => {
        focused = false;
        settingsFocusedRef.current = false;
        settingsFocusRevisionRef.current += 1;
        backgroundPermissionRequestRef.current += 1;
        backgroundPermissionPendingRef.current = false;
      };
    }, []),
  );

  function captureSettingsAction() {
    const focusRevision = settingsFocusRevisionRef.current;
    const generation = settingsSnapshotGenerationRef.current;
    const isDataCurrent = () =>
      generation !== null && generation === getSettingsDataGeneration();
    return {
      isDataCurrent,
      isCurrent: () =>
        settingsFocusedRef.current &&
        settingsFocusRevisionRef.current === focusRevision &&
        isDataCurrent(),
    };
  }

  async function chooseRest(seconds: number) {
    const action = captureSettingsAction();
    if (backupBusyRef.current || !action.isCurrent()) return;
    try {
      await updateSettings({ restSeconds: seconds });
      if (!action.isCurrent()) return;
      setRestSeconds(seconds);
      hapticTap();
    } catch {
      if (action.isCurrent()) showSettingsSaveError();
    }
  }

  async function chooseUnit(unit: WeightUnit) {
    const action = captureSettingsAction();
    if (backupBusyRef.current || !action.isCurrent()) return;
    try {
      await updateSettings({ weightUnit: unit });
      if (!action.isCurrent()) return;
      setWeightUnit(unit);
      hapticTap();
    } catch {
      if (action.isCurrent()) showSettingsSaveError();
    }
  }

  async function chooseFeedbackSetting(
    patch: Partial<
      FeedbackSettings & { smartProgression: ProgressionSettings }
    >,
    isCurrent?: () => boolean,
  ) {
    const action = captureSettingsAction();
    if (
      backupBusyRef.current ||
      feedbackWritePendingRef.current ||
      !action.isCurrent() ||
      (isCurrent && !isCurrent())
    ) {
      return false;
    }
    feedbackWritePendingRef.current = true;
    setFeedbackWritePending(true);
    try {
      const saved = isCurrent
        ? await updateSettingsIfCurrent(patch, isCurrent)
        : (await updateSettings(patch), true);
      if (!saved || !action.isDataCurrent()) return false;
      if (typeof patch.hapticsEnabled === "boolean") {
        setHapticsEnabled(patch.hapticsEnabled);
      }
      if (
        "restTimerEnabled" in patch ||
        "soundsEnabled" in patch ||
        "soundTheme" in patch ||
        "soundRestComplete" in patch ||
        "soundRestInBackground" in patch
      ) {
        await updateRestTimerFeedbackSettings(patch);
      }
      if (!action.isDataCurrent()) return false;
      if (patch.soundsEnabled === false) stopAppSounds();
      if (isCurrent && !isCurrent()) return false;
      // Persist the user's choice even if they navigate away, but do not let a
      // delayed write update an unfocused screen or vibrate on the next route.
      if (!action.isCurrent()) return true;
      setFeedbackSettings((current) => ({ ...current, ...patch }));
      hapticTap();
      return true;
    } catch {
      if (action.isCurrent() && (!isCurrent || isCurrent())) {
        showSettingsSaveError();
      }
      return false;
    } finally {
      feedbackWritePendingRef.current = false;
      setFeedbackWritePending(false);
    }
  }

  async function previewSound(theme: SoundTheme) {
    if (
      backupBusyRef.current ||
      feedbackWritePendingRef.current ||
      !captureSettingsAction().isCurrent()
    )
      return;
    hapticTap();
    const settings: AppSettings = {
      restSeconds,
      weightUnit,
      ...feedbackSettings,
      soundTheme: theme,
    };
    await playAppSound("restComplete", settings, { preview: true });
  }

  async function chooseBackgroundRestSound(enabled: boolean) {
    const action = captureSettingsAction();
    if (
      backupBusyRef.current ||
      feedbackWritePendingRef.current ||
      backgroundPermissionPendingRef.current ||
      !action.isCurrent()
    ) {
      return;
    }
    const requestToken = backgroundPermissionRequestRef.current + 1;
    backgroundPermissionRequestRef.current = requestToken;
    const isCurrent = () =>
      action.isCurrent() &&
      backgroundPermissionRequestRef.current === requestToken &&
      !backupBusyRef.current;
    backgroundPermissionPendingRef.current = true;
    setBackgroundPermissionPending(true);
    try {
      if (enabled) {
        if (Platform.OS === "web") {
          hapticWarning();
          Alert.alert(
            t(
              "Nur auf dem iPhone verfügbar",
              "Available on iPhone only",
              "Dostępne tylko na iPhonie",
            ),
            t(
              "Der Pausenklang im Hintergrund kann nur auf deinem iPhone aktiviert werden.",
              "The background rest sound can only be enabled on your iPhone.",
              "Dźwięk końca przerwy w tle można włączyć tylko na iPhonie.",
            ),
          );
          return;
        }
        const granted = await requestRestTimerNotificationPermission().catch(
          () => false,
        );
        if (!isCurrent()) return;
        if (!granted) {
          hapticWarning();
          Alert.alert(
            t(
              "Mitteilungen deaktiviert",
              "Notifications are off",
              "Powiadomienia są wyłączone",
            ),
            t(
              "Erlaube Mitteilungen in den iOS-Einstellungen, damit Zaymax das Pausenende auch bei gesperrtem Bildschirm melden kann.",
              "Allow notifications in iOS Settings so Zaymax can signal the end of a rest while the screen is locked.",
              "Zezwól na powiadomienia w ustawieniach iOS, aby Zaymax mógł sygnalizować koniec przerwy także przy zablokowanym ekranie.",
            ),
          );
          return;
        }
      }
      if (!isCurrent()) return;
      await chooseFeedbackSetting(
        { soundRestInBackground: enabled },
        isCurrent,
      );
    } finally {
      if (backgroundPermissionRequestRef.current === requestToken) {
        backgroundPermissionPendingRef.current = false;
        setBackgroundPermissionPending(false);
      }
    }
  }

  async function chooseLanguage(nextLanguage: AppLanguage) {
    const action = captureSettingsAction();
    if (backupBusyRef.current || !action.isCurrent()) return;
    try {
      const synchronized = await runSettingsUpdate(() =>
        runJournalTask(async () => {
          if (!action.isDataCurrent()) return;
          await setLanguage(nextLanguage);
          return synchronizeWidget(nextLanguage);
        }),
      );
      if (!action.isCurrent()) return;
      hapticTap();
      if (!synchronized) showWidgetSyncWarning();
    } catch {
      if (action.isCurrent()) showSettingsSaveError();
    }
  }

  async function synchronizeWidget(
    nextLanguage: AppLanguage,
    clearNotifications = false,
  ) {
    let synchronized = true;
    if (clearNotifications) {
      await dismissAllLockScreenReminders().catch(() => {
        synchronized = false;
      });
      await clearStreakWidget();
    }
    try {
      const notes = await loadReminders();
      const pinned = getPinnedLockScreenReminder(notes);
      const status = await updatePinnedNoteWidget(
        pinned?.text,
        widgetEmptyLabel(nextLanguage),
      );
      if (
        status === "storage-unavailable" ||
        ((pinned || clearNotifications) && status === "requires-native-build")
      ) {
        synchronized = false;
      }
    } catch {
      synchronized = false;
    }
    return synchronized;
  }

  function widgetSyncWarningText() {
    return t(
      "Der Vorgang in der App ist abgeschlossen. Das Sperrbildschirm-Widget oder alte Mitteilungen konnten noch nicht aktualisiert werden. Bitte öffne das Tagebuch und prüfe die angeheftete Notiz.",
      "The operation in the app is complete. The Lock Screen widget or old notifications could not be updated yet. Please open the journal and check the pinned note.",
      "Operacja w aplikacji została zakończona. Nie udało się jeszcze zaktualizować widżetu ekranu blokady lub starych powiadomień. Otwórz dziennik i sprawdź przypiętą notatkę.",
    );
  }

  function showWidgetSyncWarning() {
    Alert.alert(
      t(
        "Gespeichert – Widget prüfen",
        "Saved — check widget",
        "Zapisano — sprawdź widżet",
      ),
      widgetSyncWarningText(),
    );
  }

  function returnToFreshHome() {
    // A settings screen can sit above an active workout/editor. Drop that old
    // stack so Back cannot reopen a draft whose underlying data was replaced.
    router.dismissAll();
    router.replace("/");
  }

  function showSettingsSaveError(retry?: () => void) {
    hapticWarning();
    Alert.alert(
      t(
        "Einstellung nicht gespeichert",
        "Setting not saved",
        "Nie zapisano ustawienia",
      ),
      t(
        "Bitte versuche es erneut. Deine bisherige Einstellung bleibt erhalten.",
        "Please try again. Your previous setting remains unchanged.",
        "Spróbuj ponownie. Poprzednie ustawienie pozostaje bez zmian.",
      ),
      ...(retry
        ? [
            [
              {
                text: t("Abbrechen", "Cancel", "Anuluj"),
                style: "cancel" as const,
              },
              { text: t("Wiederholen", "Retry", "Ponów"), onPress: retry },
            ],
          ]
        : []),
    );
  }

  async function exportData() {
    if (backupBusyRef.current) return;
    hapticAction();
    setDataOperationBusy(true);
    try {
      const snapshot = await runLocalDataTask(() => createBackupSnapshot());
      const fileName = await createBackup(snapshot);
      // The native share API also resolves when the user cancels. Do not claim
      // a saved backup: our temporary internal copy has already been removed.
      hapticTap();
      Alert.alert(
        t(
          "Backup-Export beendet",
          "Backup export finished",
          "Zakończono eksport kopii",
        ),
        Platform.OS === "web"
          ? t(
              `Der Download von ${fileName} wurde vorbereitet. Prüfe, ob die Datei gespeichert wurde, und bewahre sie sicher auf.`,
              `The download of ${fileName} was prepared. Check that the file was saved and keep it somewhere safe.`,
              `Przygotowano pobranie pliku ${fileName}. Sprawdź, czy plik został zapisany, i przechowuj go w bezpiecznym miejscu.`,
            )
          : t(
              "Nur wenn du die Datei im Teilen-Menü gespeichert oder geteilt hast, bleibt eine Kopie erhalten. Bei Abbruch wurde kein Backup gespeichert. Prüfe die Datei am gewählten Speicherort, bevor du App-Daten löschst.",
              "A copy is kept only if you saved or shared the file in the share sheet. Cancelling does not save a backup. Check the file at your chosen destination before deleting app data.",
              "Kopia pozostaje tylko wtedy, gdy zapiszesz lub udostępnisz plik w menu udostępniania. Anulowanie nie zapisuje kopii. Sprawdź plik w wybranym miejscu przed usunięciem danych aplikacji.",
            ),
      );
    } catch {
      hapticWarning();
      Alert.alert(
        t("Backup nicht möglich", "Could not create backup"),
        t(
          "Die Backup-Datei konnte nicht gespeichert oder geteilt werden.",
          "The backup file could not be saved or shared.",
        ),
      );
    } finally {
      setDataOperationBusy(false);
    }
  }

  async function importData() {
    if (backupBusyRef.current) return;
    hapticAction();
    setDataOperationBusy(true);
    try {
      const backup = await pickBackup();
      if (!backup) {
        setDataOperationBusy(false);
        return;
      }
      let restorationStarted = false;
      Alert.alert(
        t("Backup wiederherstellen?", "Restore backup?"),
        t(
          "Deine aktuellen lokalen Daten werden durch den Inhalt dieser Datei ersetzt.",
          "Your current local data will be replaced with the contents of this file.",
        ),
        [
          {
            text: t("Abbrechen", "Cancel"),
            style: "cancel",
            onPress: () => {
              hapticTap();
              setDataOperationBusy(false);
            },
          },
          {
            text: t("Wiederherstellen", "Restore"),
            onPress: async () => {
              if (restorationStarted) return;
              restorationStarted = true;
              try {
                const savedLanguage = backup.data[LANGUAGE_STORAGE_KEY];
                const restoredLanguage: AppLanguage =
                  savedLanguage === "en" || savedLanguage === "pl"
                    ? savedLanguage
                    : "de";
                const synchronized = await runLocalDataTask(
                  async () => {
                    await restoreBackup(backup);
                    applyStoredLanguage(restoredLanguage);
                    return synchronizeWidget(restoredLanguage, true);
                  },
                  { replaceData: true },
                );
                await refreshHapticsSetting();
                hapticSuccess();
                returnToFreshHome();
                Alert.alert(
                  t("Backup geladen", "Backup restored"),
                  t(
                    "Deine lokalen Daten wurden wiederhergestellt.",
                    "Your local data has been restored.",
                  ) + (synchronized ? "" : `\n\n${widgetSyncWarningText()}`),
                );
              } catch {
                // Replacement invalidates old editors even if storage rolled
                // back. Reload from storage rather than reopening stale screens.
                await refreshHapticsSetting();
                returnToFreshHome();
                hapticWarning();
                Alert.alert(
                  t("Wiederherstellung fehlgeschlagen", "Restore failed"),
                  t(
                    "Die Daten konnten nicht wiederhergestellt werden.",
                    "The data could not be restored.",
                  ),
                );
              } finally {
                setDataOperationBusy(false);
              }
            },
          },
        ],
        {
          cancelable: true,
          onDismiss: () => {
            if (!restorationStarted) setDataOperationBusy(false);
          },
        },
      );
    } catch {
      setDataOperationBusy(false);
      hapticWarning();
      Alert.alert(
        t(
          "Backup konnte nicht geladen werden",
          "Could not load backup",
          "Nie udało się wczytać kopii",
        ),
        t(
          "Die Datei konnte nicht gelesen, geprüft oder intern bereinigt werden. Deine App-Daten wurden nicht verändert. Versuche es erneut mit einer gültigen Zaymax-Backup-Datei.",
          "The file could not be read, validated or cleaned up internally. Your app data was not changed. Try again with a valid Zaymax backup file.",
          "Nie udało się odczytać, sprawdzić lub usunąć wewnętrznej kopii pliku. Dane aplikacji nie zostały zmienione. Spróbuj ponownie z prawidłowym plikiem kopii Zaymax.",
        ),
      );
    }
  }

  function clearData() {
    if (backupBusyRef.current) return;
    setDataOperationBusy(true);
    let deletionStarted = false;
    hapticWarning();
    Alert.alert(
      t("Alle Daten löschen?", "Delete all data?"),
      t(
        "Workouts, Historie, Tagebuch, Session, Einstellungen und interne Backup-Dateien werden entfernt. Selbst gespeicherte oder geteilte Backups bleiben erhalten.",
        "Workouts, history, journal, active session, settings and internal backup files will be removed. Backups you saved or shared elsewhere will remain.",
        "Treningi, historia, dziennik, aktywna sesja, ustawienia i wewnętrzne pliki kopii zapasowych zostaną usunięte. Kopie zapisane lub udostępnione poza aplikacją pozostaną.",
      ),
      [
        {
          text: t("Abbrechen", "Cancel"),
          style: "cancel",
          onPress: () => setDataOperationBusy(false),
        },
        {
          text: t("Löschen", "Delete"),
          style: "destructive",
          onPress: async () => {
            if (deletionStarted) return;
            deletionStarted = true;
            try {
              const synchronized = await runLocalDataTask(
                async () => {
                  // Do not report a successful reset if sensitive export
                  // files remain. A cleanup failure preserves app records.
                  await cleanupInternalBackupFiles();
                  const allKeys = await AsyncStorage.getAllKeys();
                  const zaymaxKeys = allKeys.filter((key) =>
                    key.startsWith("zaymax."),
                  );
                  if (zaymaxKeys.length)
                    await AsyncStorage.multiRemove(zaymaxKeys);
                  applyStoredLanguage("de");
                  return synchronizeWidget("de", true);
                },
                { replaceData: true },
              );
              await refreshHapticsSetting();
              hapticSuccess();
              Alert.alert(
                t("Erledigt", "Done"),
                t(
                  "Deine lokalen Daten wurden gelöscht.",
                  "Your local data has been deleted.",
                ) + (synchronized ? "" : `\n\n${widgetSyncWarningText()}`),
              );
              returnToFreshHome();
            } catch {
              await refreshHapticsSetting();
              returnToFreshHome();
              hapticWarning();
              Alert.alert(
                t(
                  "Daten nicht vollständig gelöscht",
                  "Data not fully deleted",
                  "Dane nie zostały całkowicie usunięte",
                ),
                t(
                  "Bitte versuche es erneut.",
                  "Please try again.",
                  "Spróbuj ponownie.",
                ),
              );
            } finally {
              setDataOperationBusy(false);
            }
          },
        },
      ],
      {
        cancelable: true,
        onDismiss: () => {
          if (!deletionStarted) setDataOperationBusy(false);
        },
      },
    );
  }

  const settingsControlsDisabled =
    backupBusy ||
    !settingsReady ||
    settingsSnapshotGenerationRef.current !== getSettingsDataGeneration();
  const feedbackControlsDisabled =
    settingsControlsDisabled || feedbackWritePending;

  return (
    <ScreenContainer className="px-5" containerClassName="bg-background">
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 40 }}
      >
        <View style={{ paddingTop: 12, paddingBottom: 4 }}>
          <GlassButton
            accessibilityRole="button"
            accessibilityLabel={t("Zurück zu Heute", "Back to Today")}
            onPress={() => {
              hapticTap();
              router.replace("/");
            }}
            style={{ alignSelf: "flex-start", maxWidth: "100%" }}
            surfaceStyle={{
              minHeight: 44,
              paddingHorizontal: 14,
              paddingVertical: 10,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <IconSymbol
              name="chevron.left"
              size={17}
              color={colors.foreground}
            />
            <Text
              testID="settings-back-label"
              style={[
                ZAYMAX_DESIGN.typography.body,
                {
                  marginLeft: 6,
                  color: colors.foreground,
                  fontWeight: "500",
                  flexShrink: 1,
                  textAlign: "center",
                },
              ]}
            >
              {t("Zurück zu Heute", "Back to Today")}
            </Text>
          </GlassButton>
          <Text
            accessibilityRole="header"
            style={{
              ...ZAYMAX_DESIGN.typography.pageTitle,
              color: colors.foreground,
              marginTop: 16,
            }}
          >
            {t("Einstellungen", "Settings")}
          </Text>
        </View>

        <SettingsPanel
          testID="settings-appearance"
          title={t("Aussehen", "Appearance", "Wygląd")}
          colors={colors}
          style={{ marginTop: 16 }}
        >
          <View style={{ paddingBottom: 8 }}>
            <AppIconPicker variant="row" />
          </View>
        </SettingsPanel>

        <SettingsPanel
          title={t("App-Sprache", "App language")}
          detail={t(
            "Deutsch bleibt die Standardsprache.",
            "German remains the default language.",
          )}
          colors={colors}
        >
          <View
            testID="settings-language-options"
            style={{
              paddingVertical: 12,
              flexDirection: "row",
              flexWrap: "wrap",
              gap: 8,
            }}
          >
            {languageOptions.map((option) => {
              const active = language === option.value;
              return (
                <MotionPressable
                  key={option.value}
                  accessibilityRole="radio"
                  accessibilityState={{
                    checked: active,
                    disabled: settingsControlsDisabled,
                  }}
                  accessibilityLabel={option.accessibilityLabel}
                  disabled={settingsControlsDisabled}
                  onPress={() => void chooseLanguage(option.value)}
                  style={({ pressed }) => [
                    choiceStyle(active),
                    {
                      flexGrow: 1,
                      flexBasis: 72 * fontScale,
                      minWidth: 0,
                      maxWidth: "100%",
                      minHeight: 56,
                      paddingHorizontal: 4,
                      paddingVertical: 8,
                      borderRadius: ZAYMAX_DESIGN.radius.nested,
                      borderCurve: "continuous",
                      opacity: settingsControlsDisabled
                        ? 0.45
                        : pressed
                          ? 0.7
                          : 1,
                    },
                  ]}
                >
                  <Text
                    style={{
                      ...ZAYMAX_DESIGN.typography.button,
                      color: active ? colors.foreground : colors.muted,
                      textAlign: "center",
                    }}
                  >
                    {option.label}
                  </Text>
                  <Text
                    style={{
                      ...ZAYMAX_DESIGN.typography.caption,
                      marginTop: 2,
                      color: active
                        ? ZAYMAX_DESIGN.colors.accent
                        : colors.muted,
                      textAlign: "center",
                    }}
                  >
                    {active
                      ? t("Aktiv", "Active", "Aktywny")
                      : t("Wählen", "Select", "Wybierz")}
                  </Text>
                </MotionPressable>
              );
            })}
          </View>
        </SettingsPanel>

        <SettingsPanel
          testID="settings-training-group"
          title={t("Training", "Training", "Trening")}
          colors={colors}
        >
          <SettingsToggle
            label="Smart Progression"
            detail={t(
              "Passt die Ziele beim nächsten Training automatisch an deine Leistung an.",
              "Automatically adjusts targets for your next workout.",
              "Automatycznie dostosowuje cele kolejnego treningu.",
            )}
            checked={progressionSettings.enabled}
            disabled={feedbackControlsDisabled}
            onPress={() =>
              void chooseFeedbackSetting({
                smartProgression: {
                  ...progressionSettings,
                  enabled: !progressionSettings.enabled,
                },
              })
            }
            colors={colors}
          />
          {progressionSettings.enabled ? (
            <View>
              {(
                [
                  ["gentle", t("Sanft", "Gentle", "Łagodny")],
                  ["balanced", t("Ausgewogen", "Balanced", "Zrównoważony")],
                  ["ambitious", t("Ambitioniert", "Ambitious", "Ambitny")],
                ] as const
              ).map(([mode, label]) => (
                <MotionPressable
                  key={mode}
                  accessibilityRole="radio"
                  accessibilityLabel={label}
                  accessibilityState={{
                    checked: progressionSettings.mode === mode,
                    disabled: feedbackControlsDisabled,
                  }}
                  disabled={feedbackControlsDisabled}
                  onPress={() =>
                    void chooseFeedbackSetting({
                      smartProgression: {
                        ...progressionSettings,
                        mode,
                      },
                    })
                  }
                  style={{
                    minHeight: 48,
                    opacity: feedbackControlsDisabled ? 0.45 : 1,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 12,
                    paddingVertical: 8,
                  }}
                >
                  <Text style={rowLabelStyle(colors)}>{label}</Text>
                  <IconSymbol
                    name={
                      progressionSettings.mode === mode
                        ? "checkmark.circle.fill"
                        : "circle"
                    }
                    size={20}
                    color={
                      progressionSettings.mode === mode
                        ? ZAYMAX_DESIGN.colors.accent
                        : colors.muted
                    }
                  />
                </MotionPressable>
              ))}
              <SettingsToggle
                label={t("Kraft", "Strength", "Siła")}
                checked={progressionSettings.strength}
                disabled={feedbackControlsDisabled}
                onPress={() =>
                  void chooseFeedbackSetting({
                    smartProgression: {
                      ...progressionSettings,
                      strength: !progressionSettings.strength,
                    },
                  })
                }
                colors={colors}
              />
              <SettingsToggle
                label="Cardio"
                checked={progressionSettings.cardio}
                disabled={feedbackControlsDisabled}
                onPress={() =>
                  void chooseFeedbackSetting({
                    smartProgression: {
                      ...progressionSettings,
                      cardio: !progressionSettings.cardio,
                    },
                  })
                }
                colors={colors}
              />
            </View>
          ) : null}
          <View style={rowDivider(colors.border)} />
          <SettingsToggle
            testID="settings-rest-timer-toggle"
            label={t("Pausentimer", "Rest timer", "Minutnik przerwy")}
            detail={t(
              "Startet nach einem abgeschlossenen Satz.",
              "Starts after a completed set.",
              "Uruchamia się po ukończeniu serii.",
            )}
            checked={feedbackSettings.restTimerEnabled}
            disabled={feedbackControlsDisabled}
            onPress={() =>
              void chooseFeedbackSetting({
                restTimerEnabled: !feedbackSettings.restTimerEnabled,
              })
            }
            colors={colors}
          />
          <View style={rowDivider(colors.border)} />
          <View style={{ paddingVertical: 12 }}>
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                columnGap: 12,
                rowGap: 4,
              }}
            >
              <Text style={rowLabelStyle(colors)}>
                {t("Pausenzeit", "Rest time")}
              </Text>
              <Text
                style={{
                  ...ZAYMAX_DESIGN.typography.caption,
                  color: colors.muted,
                  fontVariant: ["tabular-nums"],
                }}
              >
                {formatRest(restSeconds)}
              </Text>
            </View>
            <Text style={rowDetailStyle(colors)}>
              {t(
                feedbackSettings.restTimerEnabled
                  ? "Wird im aktiven Training verwendet."
                  : "Bleibt gespeichert, während der Timer ausgeschaltet ist.",
                feedbackSettings.restTimerEnabled
                  ? "Used during an active workout."
                  : "Remains saved while the timer is off.",
                feedbackSettings.restTimerEnabled
                  ? "Używany podczas aktywnego treningu."
                  : "Pozostaje zapisany, gdy minutnik jest wyłączony.",
              )}
            </Text>
            <View
              testID="settings-rest-options"
              style={{
                marginTop: 12,
                flexDirection: "row",
                flexWrap: "wrap",
                gap: 6,
              }}
            >
              {restOptions.map((seconds) => {
                const active = restSeconds === seconds;
                return (
                  <MotionPressable
                    key={seconds}
                    accessibilityRole="radio"
                    accessibilityState={{
                      checked: active,
                      disabled:
                        feedbackControlsDisabled ||
                        !feedbackSettings.restTimerEnabled,
                    }}
                    accessibilityLabel={`${t("Pausenzeit", "Rest time", "Czas przerwy")} ${formatRest(seconds)}`}
                    disabled={
                      feedbackControlsDisabled ||
                      !feedbackSettings.restTimerEnabled
                    }
                    onPress={() => void chooseRest(seconds)}
                    style={({ pressed }) => [
                      choiceStyle(active),
                      {
                        minWidth: 44,
                        minHeight: 44,
                        flexGrow: 1,
                        flexBasis: 44 * fontScale,
                        maxWidth: "100%",
                        paddingVertical: 10,
                        opacity:
                          feedbackControlsDisabled ||
                          !feedbackSettings.restTimerEnabled
                            ? 0.45
                            : pressed
                              ? 0.7
                              : 1,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: active ? colors.foreground : colors.muted,
                        fontSize: 14,
                        lineHeight: 20,
                        fontWeight: "600",
                        fontVariant: ["tabular-nums"],
                        textAlign: "center",
                      }}
                    >
                      {formatRest(seconds).replace(" min", "")}
                    </Text>
                  </MotionPressable>
                );
              })}
            </View>
          </View>
          <View
            testID="settings-training-divider"
            style={{
              height: StyleSheet.hairlineWidth,
              backgroundColor: colors.border,
            }}
          />
          <View style={{ paddingVertical: 12 }}>
            <Text style={rowLabelStyle(colors)}>
              {t("Gewichtseinheit", "Weight unit")}
            </Text>
            <Text style={rowDetailStyle(colors)}>
              {t(
                "Wird im Editor, Training und Verlauf angezeigt.",
                "Shown in the editor, workout and history.",
              )}
            </Text>
            <View
              testID="settings-unit-options"
              style={{ marginTop: 12, flexDirection: "row", gap: 6 }}
            >
              {(["kg", "lbs"] as WeightUnit[]).map((unit) => {
                const active = weightUnit === unit;
                return (
                  <MotionPressable
                    key={unit}
                    accessibilityRole="radio"
                    accessibilityState={{
                      checked: active,
                      disabled: settingsControlsDisabled,
                    }}
                    accessibilityLabel={
                      unit === "kg"
                        ? t("Kilogramm", "Kilograms", "Kilogramy")
                        : t("Pfund", "Pounds", "Funty")
                    }
                    disabled={settingsControlsDisabled}
                    onPress={() => void chooseUnit(unit)}
                    style={({ pressed }) => [
                      choiceStyle(active),
                      {
                        flex: 1,
                        minHeight: 44,
                        paddingVertical: 10,
                        opacity: settingsControlsDisabled
                          ? 0.45
                          : pressed
                            ? 0.7
                            : 1,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        ...ZAYMAX_DESIGN.typography.button,
                        color: active ? colors.foreground : colors.muted,
                      }}
                    >
                      {unit}
                    </Text>
                  </MotionPressable>
                );
              })}
            </View>
          </View>
        </SettingsPanel>

        <SettingsPanel
          testID="settings-sound-group"
          title={t("Sounds & Haptik", "Sounds & haptics", "Dźwięki i haptyka")}
          detail={t(
            "Dezente Signale für wichtige Momente im Training.",
            "Subtle cues for important workout moments.",
            "Subtelne sygnały ważnych momentów treningu.",
          )}
          colors={colors}
        >
          <SettingsToggle
            testID="settings-sounds-toggle"
            label={t("App-Sounds", "App sounds", "Dźwięki aplikacji")}
            detail={t(
              "Schaltet alle Trainingsklänge gemeinsam ein oder aus.",
              "Turns all workout sounds on or off together.",
              "Włącza lub wyłącza wszystkie dźwięki treningu.",
            )}
            checked={feedbackSettings.soundsEnabled}
            disabled={feedbackControlsDisabled}
            onPress={() =>
              void chooseFeedbackSetting({
                soundsEnabled: !feedbackSettings.soundsEnabled,
              })
            }
            colors={colors}
          />
          <View style={rowDivider(colors.border)} />
          <SettingsToggle
            testID="settings-haptics-toggle"
            label={t(
              "Haptisches Feedback",
              "Haptic feedback",
              "Wibracje haptyczne",
            )}
            detail={t(
              "Steuert Berührungen, Erfolge und Warnungen unabhängig von Sounds.",
              "Controls taps, achievements and warnings independently from sounds.",
              "Steruje dotknięciami, sukcesami i ostrzeżeniami niezależnie od dźwięków.",
            )}
            checked={feedbackSettings.hapticsEnabled}
            disabled={feedbackControlsDisabled}
            onPress={() =>
              void chooseFeedbackSetting({
                hapticsEnabled: !feedbackSettings.hapticsEnabled,
              })
            }
            colors={colors}
          />

          <View style={rowDivider(colors.border)} />
          <View style={{ paddingTop: 12 }}>
            <Text style={rowLabelStyle(colors)}>
              {t("Klangwelt", "Sound theme", "Motyw dźwiękowy")}
            </Text>
            <Text style={rowDetailStyle(colors)}>
              {t(
                "Drei sanfte Klangwelten. Höre dir den jeweiligen Pausenhinweis an.",
                "Three gentle sound themes. Preview each rest reminder.",
                "Trzy łagodne motywy. Odsłuchaj przypomnienie o końcu przerwy.",
              )}
            </Text>
            <Text
              testID="settings-sound-system-hint"
              style={rowDetailStyle(colors)}
            >
              {t(
                "Die Vorschau folgt Lautstärke und Stummmodus deines iPhones.",
                "Previews follow your iPhone volume and Silent Mode.",
                "Podgląd respektuje głośność i tryb cichy iPhone’a.",
              )}
            </Text>
          </View>
          <View testID="settings-sound-themes" style={{ marginTop: 4 }}>
            {(["silk", "bloom", "glass"] as SoundTheme[]).map((theme) => {
              const active = feedbackSettings.soundTheme === theme;
              const label =
                theme === "silk"
                  ? t("Seide", "Silk", "Jedwab")
                  : theme === "bloom"
                    ? t("Blüte", "Bloom", "Rozkwit")
                    : t("Glas", "Glass", "Szkło");
              const description =
                theme === "silk"
                  ? t("Weich & warm", "Soft & warm", "Miękko i ciepło")
                  : theme === "bloom"
                    ? t(
                        "Hell & freundlich",
                        "Bright & friendly",
                        "Jasno i łagodnie",
                      )
                    : t(
                        "Klar & sanft",
                        "Clear & gentle",
                        "Czysto i delikatnie",
                      );
              return (
                <View
                  key={theme}
                  testID={`settings-sound-row-${theme}`}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 8,
                    borderBottomWidth:
                      theme === "glass" ? 0 : StyleSheet.hairlineWidth,
                    borderBottomColor: colors.border,
                  }}
                >
                  <MotionPressable
                    accessibilityRole="radio"
                    accessibilityState={{
                      checked: active,
                      disabled: feedbackControlsDisabled,
                    }}
                    accessibilityLabel={t(
                      `Klangwelt ${label}`,
                      `Sound theme ${label}`,
                      `Motyw dźwiękowy ${label}`,
                    )}
                    disabled={feedbackControlsDisabled}
                    onPress={() =>
                      void chooseFeedbackSetting({ soundTheme: theme })
                    }
                    style={({ pressed }) => ({
                      minHeight: 56,
                      flex: 1,
                      minWidth: 0,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 10,
                      paddingVertical: 10,
                      backgroundColor: "transparent",
                      opacity: feedbackControlsDisabled
                        ? 0.45
                        : pressed
                          ? 0.68
                          : 1,
                    })}
                  >
                    <View
                      pointerEvents="none"
                      style={{ width: 20, flexShrink: 0 }}
                    >
                      {active ? (
                        <IconSymbol
                          name="checkmark.circle.fill"
                          size={18}
                          color={ZAYMAX_DESIGN.colors.accent}
                        />
                      ) : null}
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={rowLabelStyle(colors)}>{label}</Text>
                      <Text
                        style={{
                          ...ZAYMAX_DESIGN.typography.caption,
                          color: colors.muted,
                        }}
                      >
                        {description}
                        {active
                          ? ` · ${t("Ausgewählt", "Selected", "Wybrano")}`
                          : ""}
                      </Text>
                    </View>
                  </MotionPressable>
                  <MotionPressable
                    testID={`settings-sound-preview-${theme}`}
                    accessibilityRole="button"
                    accessibilityState={{
                      disabled: feedbackControlsDisabled,
                    }}
                    accessibilityLabel={t(
                      `${label} anhören`,
                      `Preview ${label}`,
                      `Odsłuchaj ${label}`,
                    )}
                    disabled={feedbackControlsDisabled}
                    onPress={() => void previewSound(theme)}
                    style={({ pressed }) => ({
                      width: 44,
                      minWidth: 44,
                      minHeight: 44,
                      height: 44,
                      flexShrink: 0,
                      alignItems: "center",
                      justifyContent: "center",
                      borderRadius: ZAYMAX_DESIGN.radius.round,
                      borderCurve: "continuous",
                      backgroundColor: ZAYMAX_DESIGN.colors.surfaceRaised,
                      opacity: feedbackControlsDisabled
                        ? 0.45
                        : pressed
                          ? 0.62
                          : 1,
                    })}
                  >
                    <IconSymbol
                      name="play.fill"
                      size={16}
                      color={colors.foreground}
                    />
                  </MotionPressable>
                </View>
              );
            })}
          </View>

          <View style={rowDivider(colors.border)} />
          <Text style={{ ...rowLabelStyle(colors), paddingTop: 12 }}>
            {t("Erweitert", "Advanced", "Zaawansowane")}
          </Text>
          <View testID="settings-sound-events" style={{ gap: 0 }}>
            <SettingsToggle
              label={t(
                "Satz oder Cardio abgeschlossen",
                "Set or cardio completed",
                "Ukończona seria lub cardio",
              )}
              checked={feedbackSettings.soundSetComplete}
              disabled={feedbackControlsDisabled}
              compact
              onPress={() =>
                void chooseFeedbackSetting({
                  soundSetComplete: !feedbackSettings.soundSetComplete,
                })
              }
              colors={colors}
            />
            <SettingsToggle
              label={t(
                "Steigerung erreicht",
                "Improvement reached",
                "Osiągnięty postęp",
              )}
              checked={feedbackSettings.soundImprovement}
              disabled={feedbackControlsDisabled}
              compact
              onPress={() =>
                void chooseFeedbackSetting({
                  soundImprovement: !feedbackSettings.soundImprovement,
                })
              }
              colors={colors}
            />
            <SettingsToggle
              label={t("Pausenende", "Rest complete", "Koniec przerwy")}
              checked={feedbackSettings.soundRestComplete}
              disabled={feedbackControlsDisabled}
              compact
              onPress={() =>
                void chooseFeedbackSetting({
                  soundRestComplete: !feedbackSettings.soundRestComplete,
                })
              }
              colors={colors}
            />
            <SettingsToggle
              label={t(
                "Training abgeschlossen",
                "Workout completed",
                "Ukończony trening",
              )}
              checked={feedbackSettings.soundWorkoutComplete}
              disabled={feedbackControlsDisabled}
              compact
              onPress={() =>
                void chooseFeedbackSetting({
                  soundWorkoutComplete: !feedbackSettings.soundWorkoutComplete,
                })
              }
              colors={colors}
            />
            <SettingsToggle
              testID="settings-background-rest-sound"
              label={t(
                "Auch bei gesperrtem Bildschirm",
                "Also while the screen is locked",
                "Także przy zablokowanym ekranie",
              )}
              detail={t(
                "Benötigt Mitteilungen auf dem iPhone.",
                "Requires notifications on iPhone.",
                "Wymaga powiadomień na iPhonie.",
              )}
              checked={feedbackSettings.soundRestInBackground}
              disabled={
                feedbackControlsDisabled ||
                backgroundPermissionPending ||
                Platform.OS === "web"
              }
              compact
              onPress={() =>
                void chooseBackgroundRestSound(
                  !feedbackSettings.soundRestInBackground,
                )
              }
              colors={colors}
            />
          </View>
        </SettingsPanel>

        <SettingsPanel
          title={t("Lokales Backup", "Local backup")}
          detail={t(
            "Speichere alle Zaymax-Daten als Datei oder stelle sie auf einem neuen Handy wieder her.",
            "Save all Zaymax data as a file or restore it on a new phone.",
          )}
          colors={colors}
        >
          <MotionPressable
            accessibilityRole="button"
            accessibilityState={{ disabled: backupBusy, busy: backupBusy }}
            accessibilityLabel={t(
              "Backup-Datei erstellen",
              "Create backup file",
            )}
            disabled={backupBusy}
            onPress={() => void exportData()}
            style={({ pressed }) => [
              listRowStyle,
              { minHeight: 52, opacity: backupBusy ? 0.45 : pressed ? 0.6 : 1 },
            ]}
          >
            <IconSymbol
              name="square.and.arrow.up"
              size={18}
              color={colors.foreground}
            />
            <Text style={{ ...rowLabelStyle(colors), flex: 1 }}>
              {t("Backup speichern", "Save backup")}
            </Text>
            <IconSymbol name="chevron.right" size={14} color={colors.muted} />
          </MotionPressable>
          <View style={rowDivider(colors.border)} />
          <MotionPressable
            accessibilityRole="button"
            accessibilityState={{ disabled: backupBusy, busy: backupBusy }}
            accessibilityLabel={t("Backup-Datei laden", "Load backup file")}
            disabled={backupBusy}
            onPress={() => void importData()}
            style={({ pressed }) => [
              listRowStyle,
              { minHeight: 52, opacity: backupBusy ? 0.45 : pressed ? 0.6 : 1 },
            ]}
          >
            <IconSymbol
              name="arrow.counterclockwise"
              size={18}
              color={colors.foreground}
            />
            <Text style={{ ...rowLabelStyle(colors), flex: 1 }}>
              {t("Backup laden", "Load backup")}
            </Text>
            <IconSymbol name="chevron.right" size={14} color={colors.muted} />
          </MotionPressable>
        </SettingsPanel>

        <MotionPressable
          testID="settings-privacy-action"
          accessibilityRole="button"
          accessibilityLabel={t(
            "Datenschutz und Hilfe öffnen",
            "Open privacy and help",
          )}
          onPress={() => {
            hapticTap();
            router.push("/privacy" as Href);
          }}
          style={({ pressed }) => [
            listRowStyle,
            {
              marginTop: 28,
              minHeight: 64,
              paddingHorizontal: 16,
              paddingVertical: 12,
              backgroundColor: ZAYMAX_DESIGN.colors.surface,
              borderRadius: ZAYMAX_DESIGN.radius.card,
              borderCurve: "continuous",
              opacity: pressed ? 0.65 : 1,
            },
          ]}
        >
          <IconSymbol name="lock.fill" size={18} color={colors.foreground} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={rowLabelStyle(colors)}>
              {t("Datenschutz & Hilfe", "Privacy & help")}
            </Text>
            <Text
              style={{
                ...ZAYMAX_DESIGN.typography.caption,
                color: colors.muted,
                marginTop: 2,
              }}
            >
              {t(
                "Lokale Daten, Löschung, Backup und Gesundheitshinweise.",
                "Local data, deletion, backup and health notices.",
              )}
            </Text>
          </View>
          <IconSymbol name="chevron.right" size={14} color={colors.muted} />
        </MotionPressable>

        <MotionPressable
          testID="settings-delete-action"
          accessibilityRole="button"
          accessibilityLabel={t(
            "Alle lokalen Daten löschen",
            "Delete all local data",
          )}
          accessibilityState={{ disabled: backupBusy }}
          disabled={backupBusy}
          onPress={clearData}
          style={({ pressed }) => [
            listRowStyle,
            {
              marginTop: 14,
              minHeight: 64,
              paddingHorizontal: 16,
              paddingVertical: 12,
              backgroundColor: ZAYMAX_DESIGN.colors.dangerSoft,
              borderRadius: ZAYMAX_DESIGN.radius.card,
              borderCurve: "continuous",
              opacity: backupBusy ? 0.45 : pressed ? 0.6 : 1,
            },
          ]}
        >
          <IconSymbol
            name="trash.fill"
            size={18}
            color={ZAYMAX_DESIGN.colors.danger}
          />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text
              style={{
                ...ZAYMAX_DESIGN.typography.body,
                fontWeight: "600",
                color: ZAYMAX_DESIGN.colors.danger,
              }}
            >
              {t("Alle lokalen Daten löschen", "Delete all local data")}
            </Text>
            <Text
              style={{
                ...ZAYMAX_DESIGN.typography.caption,
                color: colors.muted,
                marginTop: 2,
              }}
            >
              {t(
                "Workouts, Historie, Tagebuch und Einstellungen.",
                "Workouts, history, journal and settings.",
              )}
            </Text>
          </View>
        </MotionPressable>

        <View style={{ marginTop: 28, alignItems: "center" }}>
          <Text
            style={{ ...ZAYMAX_DESIGN.typography.caption, color: colors.muted }}
          >
            {t(
              "Zaymax · Trainingsnotizen",
              "Zaymax · Training Notes",
              "Zaymax · Notatki treningowe",
            )}
          </Text>
        </View>
      </ScrollView>
    </ScreenContainer>
  );
}

const listRowStyle = {
  flexDirection: "row",
  alignItems: "center",
  gap: 12,
  paddingVertical: 10,
} as const;

function rowDivider(borderColor: string) {
  return {
    height: StyleSheet.hairlineWidth,
    backgroundColor: borderColor,
  };
}

function rowLabelStyle(colors: any) {
  return {
    ...ZAYMAX_DESIGN.typography.body,
    fontWeight: "500" as const,
    color: colors.foreground,
  };
}

function rowDetailStyle(colors: any) {
  return {
    ...ZAYMAX_DESIGN.typography.caption,
    marginTop: 2,
    color: colors.muted,
  };
}

/** Quiet segmented choice: the selected option lifts, the rest stay inset. */
function choiceStyle(active: boolean) {
  return {
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: active ? ZAYMAX_DESIGN.colors.borderStrong : "transparent",
    backgroundColor: active
      ? ZAYMAX_DESIGN.colors.surfaceRaised
      : ZAYMAX_DESIGN.colors.surfaceSoft,
    borderRadius: ZAYMAX_DESIGN.radius.round,
    borderCurve: "continuous",
  } as const;
}

function SettingsToggle({
  testID,
  label,
  detail,
  checked,
  disabled,
  compact = false,
  onPress,
  colors,
}: {
  testID?: string;
  label: string;
  detail?: string;
  checked: boolean;
  disabled: boolean;
  compact?: boolean;
  onPress: () => void;
  colors: any;
}) {
  return (
    <MotionPressable
      testID={testID}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 52,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingHorizontal: 0,
        paddingVertical: compact ? 8 : 12,
        backgroundColor: "transparent",
        opacity: disabled ? 0.45 : pressed ? 0.68 : 1,
      })}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={rowLabelStyle(colors)}>{label}</Text>
        {detail ? <Text style={rowDetailStyle(colors)}>{detail}</Text> : null}
      </View>
      <View
        pointerEvents="none"
        style={{
          width: 48,
          height: 28,
          flexShrink: 0,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: checked ? "flex-end" : "flex-start",
          borderRadius: ZAYMAX_DESIGN.radius.round,
          borderCurve: "continuous",
          backgroundColor: checked
            ? colors.foreground
            : ZAYMAX_DESIGN.colors.surfaceRaised,
          paddingHorizontal: 3,
        }}
      >
        <View
          style={{
            width: 22,
            height: 22,
            borderRadius: ZAYMAX_DESIGN.radius.round,
            borderCurve: "continuous",
            backgroundColor: checked ? colors.background : colors.muted,
          }}
        />
      </View>
    </MotionPressable>
  );
}

/**
 * A calm grouped section: a quiet header above one flat, opaque card. Rows
 * inside separate themselves with hairlines rather than nested cards.
 */
function SettingsPanel({
  testID,
  title,
  detail,
  colors,
  children,
  style,
}: {
  testID?: string;
  title: string;
  detail?: string;
  colors: any;
  children: React.ReactNode;
  style?: object;
}) {
  return (
    <View testID={testID} style={[{ marginTop: 28 }, style]}>
      <View style={{ paddingHorizontal: 4, marginBottom: 8 }}>
        <Text
          accessibilityRole="header"
          style={{
            ...ZAYMAX_DESIGN.typography.sectionTitle,
            color: colors.foreground,
          }}
        >
          {title}
        </Text>
        {detail ? (
          <Text
            style={{
              ...ZAYMAX_DESIGN.typography.caption,
              marginTop: 2,
              color: colors.muted,
            }}
          >
            {detail}
          </Text>
        ) : null}
      </View>
      <View
        style={{
          paddingHorizontal: 16,
          paddingVertical: 4,
          backgroundColor: ZAYMAX_DESIGN.colors.surface,
          borderRadius: ZAYMAX_DESIGN.radius.card,
          borderCurve: "continuous",
        }}
      >
        {children}
      </View>
    </View>
  );
}
