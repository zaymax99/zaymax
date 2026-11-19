import { useCallback, useEffect, useRef, useState } from "react";
import {
  FlatList,
  Keyboard,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Alert } from "@/lib/app-alert";
import { useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, {
  FadeIn,
  FadeInDown,
  Layout,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";

import { GlassMaterial } from "@/components/glass-material";
import { GoldAccent } from "@/components/gold-accent";
import { ScreenContainer } from "@/components/screen-container";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { ProfileBmiCard } from "@/components/profile-bmi-card";
import { ZaymaxWordmark } from "@/components/zaymax-wordmark";
import { MotionPressable } from "@/components/motion-pressable";
import { ZAYMAX_DESIGN } from "@/constants/zaymax-design";
import { useColors } from "@/hooks/use-colors";
import { useGlassPreferences } from "@/lib/glass-preferences";
import {
  hapticSelection,
  hapticSuccess,
  hapticTap,
  hapticWarning,
} from "@/lib/haptics";
import { useLanguage } from "@/lib/i18n";
import { getJournalGeneration, runJournalTask } from "@/lib/journal-tasks";
import { dismissLockScreenReminder } from "@/lib/lock-screen-reminders";
import { updatePinnedNoteWidget } from "@/lib/lock-screen-widget";
import {
  getPinnedLockScreenReminder,
  loadReminders,
  loadTrainingDays,
  reminderUid,
  saveReminders,
  saveTrainingDays,
  selectLockScreenReminder,
  type Reminder,
  type Weekday,
} from "@/lib/reminders";

const WEEKDAYS: {
  value: Weekday;
  de: string;
  en: string;
  pl: string;
  deShort: string;
  enShort: string;
  plShort: string;
}[] = [
  {
    value: "monday",
    de: "Montag",
    en: "Monday",
    pl: "Poniedziałek",
    deShort: "Mo",
    enShort: "Mon",
    plShort: "Pon",
  },
  {
    value: "tuesday",
    de: "Dienstag",
    en: "Tuesday",
    pl: "Wtorek",
    deShort: "Di",
    enShort: "Tue",
    plShort: "Wt",
  },
  {
    value: "wednesday",
    de: "Mittwoch",
    en: "Wednesday",
    pl: "Środa",
    deShort: "Mi",
    enShort: "Wed",
    plShort: "Śr",
  },
  {
    value: "thursday",
    de: "Donnerstag",
    en: "Thursday",
    pl: "Czwartek",
    deShort: "Do",
    enShort: "Thu",
    plShort: "Czw",
  },
  {
    value: "friday",
    de: "Freitag",
    en: "Friday",
    pl: "Piątek",
    deShort: "Fr",
    enShort: "Fri",
    plShort: "Pt",
  },
  {
    value: "saturday",
    de: "Samstag",
    en: "Saturday",
    pl: "Sobota",
    deShort: "Sa",
    enShort: "Sat",
    plShort: "Sob",
  },
  {
    value: "sunday",
    de: "Sonntag",
    en: "Sunday",
    pl: "Niedziela",
    deShort: "So",
    enShort: "Sun",
    plShort: "Ndz",
  },
];

export default function JournalScreen() {
  const colors = useColors("dark");
  const { reduceMotion } = useGlassPreferences();
  const { locale, t } = useLanguage();
  const insets = useSafeAreaInsets();
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [trainingDays, setTrainingDays] = useState<Weekday[]>([]);
  const [pendingDays, setPendingDays] = useState<Weekday[]>([]);
  const [dayModalVisible, setDayModalVisible] = useState(false);
  const [confettiBurst, setConfettiBurst] = useState(0);
  const [draft, setDraft] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [lockScreenBusyId, setLockScreenBusyId] = useState<string | null>(null);
  const confettiTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savingDraftRef = useRef(false);
  const savingDaysRef = useRef(false);
  const lockScreenBusyRef = useRef(false);
  const focused = useRef(false);
  const focusGeneration = useRef(0);
  const composerGeneration = useRef(0);
  const savedComposerGeneration = useRef<number | null>(null);
  const daySelectionGeneration = useRef(0);
  const journalGeneration = useRef(getJournalGeneration());

  const acknowledgeSavedComposer = useCallback(() => {
    if (!focused.current || savedComposerGeneration.current === null) return;
    if (savedComposerGeneration.current === composerGeneration.current) {
      setDraft("");
      setEditingId(null);
    }
    savedComposerGeneration.current = null;
  }, []);

  function currentFocusGuard() {
    const generation = focusGeneration.current;
    return () => focused.current && generation === focusGeneration.current;
  }

  const refresh = useCallback(() => {
    const generation = focusGeneration.current;
    const current = () =>
      focused.current && generation === focusGeneration.current;
    return runJournalTask(async () => {
      if (!current()) return;
      const [notes, days] = await Promise.all([
        loadReminders({ forUpdate: true }),
        loadTrainingDays(),
      ]);
      const legacyNotifications = notes.filter(
        (note) => note.lockScreenNotificationId,
      );
      const preferredPinnedId =
        getPinnedLockScreenReminder(notes)?.id ?? legacyNotifications[0]?.id;
      const visibleNotes = legacyNotifications.length
        ? selectLockScreenReminder(notes, preferredPinnedId ?? null)
        : notes;

      if (legacyNotifications.length) {
        await Promise.allSettled(
          legacyNotifications.map((note) =>
            dismissLockScreenReminder(note.lockScreenNotificationId!),
          ),
        );
        await saveReminders(visibleNotes);
      }

      await updatePinnedNoteWidget(
        getPinnedLockScreenReminder(visibleNotes)?.text,
        t(
          "Notiz in Zaymax auswählen",
          "Select a note in Zaymax",
          "Wybierz notatkę w Zaymax",
        ),
      );
      if (current()) {
        setReminders(visibleNotes);
        setTrainingDays(days);
        acknowledgeSavedComposer();
      }
    });
  }, [acknowledgeSavedComposer, t]);
  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      focusGeneration.current += 1;
      if (journalGeneration.current !== getJournalGeneration()) {
        journalGeneration.current = getJournalGeneration();
        composerGeneration.current += 1;
        daySelectionGeneration.current += 1;
        savedComposerGeneration.current = null;
        setReminders([]);
        setTrainingDays([]);
        setDraft("");
        setEditingId(null);
        setPendingDays([]);
        setDayModalVisible(false);
      }
      acknowledgeSavedComposer();
      // A previous focus's pin operation may finish without touching its old UI.
      if (!lockScreenBusyRef.current) setLockScreenBusyId(null);
      void refresh().catch(() => {
        // Keep the last rendered journal instead of producing an unhandled error.
      });
      return () => {
        focused.current = false;
        focusGeneration.current += 1;
      };
    }, [acknowledgeSavedComposer, refresh]),
  );
  useEffect(
    () => () => {
      if (confettiTimer.current) clearTimeout(confettiTimer.current);
    },
    [],
  );

  function beginEdit(reminder: Reminder) {
    composerGeneration.current += 1;
    hapticTap();
    setEditingId(reminder.id);
    setDraft(reminder.text);
  }

  async function saveDraft() {
    const text = draft.trim();
    if (!text || savingDraftRef.current) return;
    savingDraftRef.current = true;
    const canUpdateUi = currentFocusGuard();
    const composer = composerGeneration.current;
    try {
      await runJournalTask(async () => {
        const now = new Date().toISOString();
        const current = await loadReminders({ forUpdate: true });
        if (editingId && !current.some((item) => item.id === editingId)) {
          throw new Error("Journal entry no longer exists");
        }
        const next = editingId
          ? current.map((item) =>
              item.id === editingId ? { ...item, text, updatedAt: now } : item,
            )
          : [
              { id: reminderUid(), text, createdAt: now, updatedAt: now },
              ...current,
            ];
        await saveReminders(next);
        savedComposerGeneration.current = composer;
        const widgetResult = await updatePinnedNoteWidget(
          getPinnedLockScreenReminder(next)?.text,
          t(
            "Notiz in Zaymax auswählen",
            "Select a note in Zaymax",
            "Wybierz notatkę w Zaymax",
          ),
        );
        if (canUpdateUi()) {
          setReminders(next);
          acknowledgeSavedComposer();
          hapticSuccess();
          if (
            Platform.OS === "ios" &&
            widgetResult !== "updated" &&
            getPinnedLockScreenReminder(current)?.text !==
              getPinnedLockScreenReminder(next)?.text
          )
            showSavedWidgetSyncError();
        }
      });
    } catch {
      if (canUpdateUi()) showJournalStorageError();
    } finally {
      savingDraftRef.current = false;
    }
  }

  function cancelEdit() {
    composerGeneration.current += 1;
    hapticSelection();
    setDraft("");
    setEditingId(null);
  }

  function confirmDelete(reminder: Reminder) {
    hapticTap();
    const canUpdateUi = currentFocusGuard();
    Alert.alert(
      t("Eintrag löschen?", "Delete entry?"),
      t(
        "Dieser Tagebucheintrag wird dauerhaft entfernt.",
        "This journal entry will be removed permanently.",
      ),
      [
        { text: t("Abbrechen", "Cancel"), style: "cancel" },
        {
          text: t("Löschen", "Delete"),
          style: "destructive",
          onPress: async () => {
            if (!canUpdateUi()) return;
            const composer = composerGeneration.current;
            try {
              await runJournalTask(async () => {
                const current = await loadReminders({ forUpdate: true });
                const next = current.filter((item) => item.id !== reminder.id);
                await saveReminders(next);
                if (reminder.lockScreenNotificationId) {
                  await dismissLockScreenReminder(
                    reminder.lockScreenNotificationId,
                  );
                }
                const widgetResult = await updatePinnedNoteWidget(
                  getPinnedLockScreenReminder(next)?.text,
                  t(
                    "Notiz in Zaymax auswählen",
                    "Select a note in Zaymax",
                    "Wybierz notatkę w Zaymax",
                  ),
                );
                if (canUpdateUi()) {
                  setReminders(next);
                  if (
                    editingId === reminder.id &&
                    composer === composerGeneration.current
                  )
                    cancelEdit();
                  hapticWarning();
                  if (
                    Platform.OS === "ios" &&
                    widgetResult !== "updated" &&
                    getPinnedLockScreenReminder(current)?.text !==
                      getPinnedLockScreenReminder(next)?.text
                  )
                    showSavedWidgetSyncError();
                }
              });
            } catch {
              if (canUpdateUi()) showJournalStorageError();
            }
          },
        },
      ],
    );
  }

  async function toggleLockScreenReminder(reminder: Reminder) {
    if (lockScreenBusyRef.current) return;
    lockScreenBusyRef.current = true;
    const canUpdateUi = currentFocusGuard();
    setLockScreenBusyId(reminder.id);
    try {
      await runJournalTask(async () => {
        const current = await loadReminders({ forUpdate: true });
        const previous = current;
        const storedReminder = current.find((item) => item.id === reminder.id);
        // Another queued action may already have deleted this note. Do not unpin
        // a different note or re-create the deleted note from its stale UI object.
        if (!storedReminder) return;
        const willPin = !storedReminder.lockScreenPinned;
        const next = selectLockScreenReminder(
          current,
          willPin ? storedReminder.id : null,
        );
        const result = await updatePinnedNoteWidget(
          getPinnedLockScreenReminder(next)?.text,
          t(
            "Notiz in Zaymax auswählen",
            "Select a note in Zaymax",
            "Wybierz notatkę w Zaymax",
          ),
        );

        if (result === "unsupported") {
          if (canUpdateUi())
            Alert.alert(
              t(
                "Nur auf dem iPhone verfügbar",
                "Available on iPhone only",
                "Dostępne tylko na iPhonie",
              ),
              t(
                "Das Zaymax-Sperrbildschirm-Widget ist nur auf dem iPhone verfügbar.",
                "The Zaymax Lock Screen widget is available on iPhone only.",
                "Widżet Zaymax na ekran blokady jest dostępny tylko na iPhonie.",
              ),
            );
          return;
        }

        if (result === "requires-native-build") {
          if (canUpdateUi())
            Alert.alert(
              t(
                "Neuer iPhone-Build erforderlich",
                "New iPhone build required",
                "Wymagana jest nowa wersja na iPhone’a",
              ),
              t(
                "Das Widget ist im aktuell installierten Build noch nicht enthalten. Installiere den nächsten Zaymax-Build und wähle die Notiz danach erneut aus.",
                "The widget is not included in the currently installed build yet. Install the next Zaymax build, then select the note again.",
                "Widżet nie jest jeszcze zawarty w zainstalowanej wersji. Zainstaluj następną wersję Zaymax i ponownie wybierz notatkę.",
              ),
            );
          return;
        }

        if (result === "storage-unavailable") {
          if (canUpdateUi())
            Alert.alert(
              t(
                "Widget konnte nicht aktualisiert werden",
                "Widget could not be updated",
                "Nie udało się zaktualizować widżetu",
              ),
              t(
                "Die Notiz konnte nicht in der gemeinsamen iPhone-App-Gruppe gespeichert werden. Starte Zaymax neu und versuche es erneut.",
                "The note could not be saved to the shared iPhone App Group. Restart Zaymax and try again.",
                "Nie udało się zapisać notatki we wspólnej grupie aplikacji iPhone’a. Uruchom Zaymax ponownie i spróbuj jeszcze raz.",
              ),
            );
          return;
        }

        try {
          await saveReminders(next);
        } catch (error) {
          await updatePinnedNoteWidget(
            getPinnedLockScreenReminder(previous)?.text,
            t(
              "Notiz in Zaymax auswählen",
              "Select a note in Zaymax",
              "Wybierz notatkę w Zaymax",
            ),
          );
          throw error;
        }
        if (storedReminder.lockScreenNotificationId) {
          await dismissLockScreenReminder(
            storedReminder.lockScreenNotificationId,
          );
        }
        if (!canUpdateUi()) return;
        setReminders(next);
        if (willPin) {
          hapticSuccess();
          Alert.alert(
            t("Widget vorbereitet", "Widget ready", "Widżet gotowy"),
            t(
              "Halte den iPhone-Sperrbildschirm gedrückt, tippe auf Anpassen → Sperrbildschirm und füge dort „Zaymax Notiz“ hinzu. Danach zeigt das Widget immer die hier ausgewählte Notiz.",
              "Touch and hold the iPhone Lock Screen, tap Customize → Lock Screen, then add “Zaymax Note”. The widget will then always show the note selected here.",
              "Przytrzymaj ekran blokady iPhone’a, wybierz Dostosuj → Ekran blokady i dodaj „Zaymax Notiz”. Widżet będzie odtąd pokazywał wybraną tutaj notatkę.",
            ),
          );
        } else {
          hapticSelection();
        }
      });
    } catch {
      if (!canUpdateUi()) return;
      hapticWarning();
      Alert.alert(
        t(
          "Erinnerung nicht aktiviert",
          "Reminder not enabled",
          "Nie włączono przypomnienia",
        ),
        t(
          "Die Sperrbildschirm-Erinnerung konnte nicht geändert werden. Bitte versuche es erneut.",
          "The Lock Screen reminder could not be changed. Please try again.",
          "Nie udało się zmienić przypomnienia na ekranie blokady. Spróbuj ponownie.",
        ),
      );
    } finally {
      lockScreenBusyRef.current = false;
      if (focused.current) setLockScreenBusyId(null);
    }
  }

  function openDaySelection() {
    daySelectionGeneration.current += 1;
    hapticTap();
    Keyboard.dismiss();
    setPendingDays(trainingDays);
    setDayModalVisible(true);
  }

  function toggleDay(day: Weekday) {
    daySelectionGeneration.current += 1;
    hapticSelection();
    setPendingDays((current) =>
      current.includes(day)
        ? current.filter((item) => item !== day)
        : [...current, day],
    );
  }

  function closeDaySelection() {
    daySelectionGeneration.current += 1;
    setDayModalVisible(false);
  }

  async function confirmDays() {
    if (savingDaysRef.current) return;
    savingDaysRef.current = true;
    const canUpdateUi = currentFocusGuard();
    const selection = daySelectionGeneration.current;
    const ordered = WEEKDAYS.map((day) => day.value).filter((day) =>
      pendingDays.includes(day),
    );
    try {
      await runJournalTask(async () => {
        await saveTrainingDays(ordered);
        if (!canUpdateUi()) return;
        setTrainingDays(ordered);
        if (selection !== daySelectionGeneration.current) return;
        setDayModalVisible(false);
        setConfettiBurst((current) => current + 1);
        hapticSuccess();
        if (confettiTimer.current) clearTimeout(confettiTimer.current);
        confettiTimer.current = setTimeout(() => setConfettiBurst(0), 1250);
      });
    } catch {
      if (canUpdateUi()) showJournalStorageError();
    } finally {
      savingDaysRef.current = false;
    }
  }

  function showJournalStorageError() {
    hapticWarning();
    Alert.alert(
      t(
        "Tagebuch nicht gespeichert",
        "Journal not saved",
        "Nie zapisano dziennika",
      ),
      t(
        "Deine bisherigen Einträge bleiben erhalten. Bitte versuche es erneut.",
        "Your previous entries remain unchanged. Please try again.",
        "Poprzednie wpisy pozostają bez zmian. Spróbuj ponownie.",
      ),
    );
  }

  function showSavedWidgetSyncError() {
    Alert.alert(
      t(
        "Gespeichert · Widget nicht aktualisiert",
        "Saved · Widget not updated",
        "Zapisano · Widżet nie został zaktualizowany",
      ),
      t(
        "Deine Änderung ist in Zaymax gespeichert. Das Sperrbildschirm-Widget konnte noch nicht aktualisiert werden und zeigt möglicherweise den vorherigen Text. Öffne das Tagebuch erneut, um es noch einmal zu versuchen.",
        "Your change is saved in Zaymax. The Lock Screen widget could not be updated yet and may still show the previous text. Reopen the journal to try again.",
        "Zmiana została zapisana w Zaymax. Nie udało się jeszcze zaktualizować widżetu na ekranie blokady i może on nadal pokazywać poprzedni tekst. Otwórz dziennik ponownie, aby spróbować jeszcze raz.",
      ),
    );
  }

  const selectedDayLabels = WEEKDAYS.filter((day) =>
    trainingDays.includes(day.value),
  ).map((day) => t(day.de, day.en, day.pl));

  return (
    <ScreenContainer className="px-5" containerClassName="bg-background">
      {confettiBurst && !reduceMotion ? (
        <WhiteConfetti burst={confettiBurst} />
      ) : null}
      <FlatList
        data={reminders}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
        automaticallyAdjustKeyboardInsets={Platform.OS === "ios"}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 128, flexGrow: 1 }}
        ListHeaderComponent={
          <>
            <View className="pt-3 pb-6">
              <ZaymaxWordmark />
              <View>
                <Text
                  className="mt-1 text-foreground"
                  style={ZAYMAX_DESIGN.typography.pageTitle}
                >
                  {t("Tagebuch", "Journal")}
                </Text>
                <Text
                  className="mt-2 text-muted"
                  style={ZAYMAX_DESIGN.typography.body}
                >
                  {t(
                    "Deine Trainingstage und Gedanken für Training oder Leben.",
                    "Your training days and thoughts for workouts or life.",
                  )}
                </Text>
              </View>
            </View>

            <ProfileBmiCard />

            <View
              className="bg-surface p-[18px]"
              style={{
                position: "relative",
                overflow: "hidden",
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: ZAYMAX_DESIGN.radius.card,
                borderCurve: "continuous",
                backgroundColor: "transparent",
                ...ZAYMAX_DESIGN.shadow,
              }}
            >
              <GlassMaterial intensity={26} />
              <View className="flex-row items-start justify-between">
                <View className="flex-1 pr-3">
                  <View className="flex-row items-center gap-2">
                    <Text
                      className="text-muted"
                      style={{
                        ...ZAYMAX_DESIGN.typography.eyebrow,
                        flexShrink: 1,
                      }}
                    >
                      {t("TRAININGSWOCHE", "TRAINING WEEK")}
                    </Text>
                    <GoldAccent />
                  </View>
                  <Text
                    className="mt-2 text-foreground"
                    style={ZAYMAX_DESIGN.typography.sectionTitle}
                  >
                    {t("Deine Trainingstage", "Your training days")}
                  </Text>
                </View>
                <IconSymbol name="calendar" size={23} color={colors.primary} />
              </View>
              <View className="mt-4 flex-row flex-wrap gap-2">
                {WEEKDAYS.map((day) => {
                  const selected = trainingDays.includes(day.value);
                  return (
                    <View
                      key={day.value}
                      style={{
                        minWidth: 37,
                        borderRadius: ZAYMAX_DESIGN.radius.round,
                        borderCurve: "continuous",
                        borderWidth: 1,
                        borderColor: selected ? colors.primary : colors.border,
                        backgroundColor: selected
                          ? colors.primary
                          : colors.background,
                        paddingHorizontal: 9,
                        paddingVertical: 8,
                      }}
                    >
                      <Text
                        style={{
                          textAlign: "center",
                          color: selected ? colors.background : colors.muted,
                          fontSize: 11,
                          fontWeight: "600",
                        }}
                      >
                        {t(day.deShort, day.enShort, day.plShort)}
                      </Text>
                    </View>
                  );
                })}
              </View>
              <Text
                className="mt-3 text-muted"
                style={ZAYMAX_DESIGN.typography.body}
              >
                {selectedDayLabels.length
                  ? selectedDayLabels.join(" · ")
                  : t(
                      "Noch keine Trainingstage ausgewählt.",
                      "No training days selected yet.",
                    )}
              </Text>
              <MotionPressable
                accessibilityRole="button"
                accessibilityLabel={t(
                  "Trainingstage auswählen",
                  "Select training days",
                )}
                onPress={openDaySelection}
                style={({ pressed }) => [
                  {
                    marginTop: 16,
                    borderRadius: ZAYMAX_DESIGN.radius.round,
                    borderCurve: "continuous",
                    borderWidth: 1,
                    borderColor: colors.border,
                    backgroundColor: ZAYMAX_DESIGN.colors.surfaceSoft,
                    paddingVertical: 13,
                    paddingHorizontal: 12,
                    opacity: pressed ? 0.6 : 1,
                  },
                ]}
              >
                <Text
                  className="text-center"
                  style={{
                    ...ZAYMAX_DESIGN.typography.button,
                    color: colors.primary,
                  }}
                >
                  {t("Tage auswählen", "Select days")}
                </Text>
              </MotionPressable>
            </View>

            <Animated.View
              entering={
                reduceMotion
                  ? undefined
                  : FadeIn.duration(ZAYMAX_DESIGN.motion.quick)
              }
              style={{
                marginTop: 16,
                padding: 18,
                position: "relative",
                overflow: "hidden",
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: ZAYMAX_DESIGN.radius.card,
                borderCurve: "continuous",
                backgroundColor: "transparent",
              }}
            >
              <GlassMaterial intensity={24} />
              <Text
                className="text-muted"
                style={ZAYMAX_DESIGN.typography.eyebrow}
              >
                {editingId
                  ? t("EINTRAG BEARBEITEN", "EDIT ENTRY")
                  : t("NEUER EINTRAG", "NEW ENTRY")}
              </Text>
              <TextInput
                accessibilityLabel={
                  editingId
                    ? t(
                        "Tagebucheintrag bearbeiten",
                        "Edit journal entry",
                        "Edytuj wpis z dziennika",
                      )
                    : t(
                        "Neuer Tagebucheintrag",
                        "New journal entry",
                        "Nowy wpis w dzienniku",
                      )
                }
                value={draft}
                onChangeText={(value) => {
                  composerGeneration.current += 1;
                  setDraft(value);
                }}
                placeholder={t(
                  "Was möchtest du festhalten?",
                  "What would you like to remember?",
                )}
                placeholderTextColor={colors.muted}
                multiline
                style={{
                  minHeight: 96,
                  marginTop: 12,
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderRadius: ZAYMAX_DESIGN.radius.input,
                  borderCurve: "continuous",
                  backgroundColor: ZAYMAX_DESIGN.colors.surfaceSoft,
                  paddingHorizontal: 14,
                  paddingVertical: 12,
                  color: colors.foreground,
                  fontSize: 16,
                  lineHeight: 23,
                  textAlignVertical: "top",
                }}
              />
              <View
                className="mt-3 flex-row justify-end gap-2"
                style={{ flexWrap: "wrap" }}
              >
                {editingId ? (
                  <MotionPressable
                    accessibilityRole="button"
                    onPress={cancelEdit}
                    style={({ pressed }) => [
                      {
                        borderRadius: ZAYMAX_DESIGN.radius.round,
                        borderCurve: "continuous",
                        borderWidth: 1,
                        borderColor: colors.border,
                        paddingHorizontal: 15,
                        paddingVertical: 11,
                        minHeight: 44,
                        maxWidth: "100%",
                        opacity: pressed ? 0.6 : 1,
                      },
                    ]}
                  >
                    <Text className="font-bold text-muted">
                      {t("Abbrechen", "Cancel")}
                    </Text>
                  </MotionPressable>
                ) : null}
                <MotionPressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    editingId
                      ? t("Tagebucheintrag speichern", "Save journal entry")
                      : t("Tagebucheintrag hinzufügen", "Add journal entry")
                  }
                  onPress={() => void saveDraft()}
                  style={({ pressed }) => [
                    {
                      borderRadius: ZAYMAX_DESIGN.radius.round,
                      borderCurve: "continuous",
                      backgroundColor: ZAYMAX_DESIGN.colors.action,
                      paddingHorizontal: 18,
                      paddingVertical: 11,
                      minHeight: 44,
                      maxWidth: "100%",
                      opacity: pressed ? 0.7 : 1,
                    },
                  ]}
                >
                  <Text
                    className="text-background"
                    style={ZAYMAX_DESIGN.typography.button}
                  >
                    {editingId
                      ? t("Speichern", "Save")
                      : t("Hinzufügen", "Add")}
                  </Text>
                </MotionPressable>
              </View>
            </Animated.View>
            <Text
              className="mt-7 mb-3 text-foreground"
              style={ZAYMAX_DESIGN.typography.sectionTitle}
            >
              {t("Meine Einträge", "My entries")}
            </Text>
          </>
        }
        ListEmptyComponent={
          <View
            className="flex-1 items-center justify-center border border-border bg-surface/40 p-7"
            style={{
              borderRadius: ZAYMAX_DESIGN.radius.card,
              borderCurve: "continuous",
            }}
          >
            <IconSymbol name="pencil" size={29} color={colors.foreground} />
            <Text className="mt-4 text-center text-lg font-semibold text-foreground">
              {t("Dein Tagebuch ist noch leer", "Your journal is still empty")}
            </Text>
            <Text className="mt-2 text-center leading-5 text-muted">
              {t(
                "Halte Gedanken fürs Leben oder dein nächstes Training fest.",
                "Save thoughts for life or your next workout.",
              )}
            </Text>
          </View>
        }
        renderItem={({ item, index }) => (
          <Animated.View
            entering={
              reduceMotion
                ? undefined
                : FadeInDown.delay(Math.min(index * 18, 54)).duration(
                    ZAYMAX_DESIGN.motion.standard,
                  )
            }
            layout={
              reduceMotion
                ? undefined
                : Layout.duration(ZAYMAX_DESIGN.motion.quick)
            }
            style={{ marginBottom: 10 }}
          >
            <View
              style={{
                minHeight: 88,
                position: "relative",
                overflow: "hidden",
                borderRadius: ZAYMAX_DESIGN.radius.nested,
                borderCurve: "continuous",
                borderWidth: 1,
                borderColor:
                  editingId === item.id || item.lockScreenPinned
                    ? colors.primary
                    : colors.border,
                backgroundColor: "transparent",
                padding: 16,
              }}
            >
              <GlassMaterial
                raised={Boolean(item.lockScreenPinned)}
                intensity={22}
                radius={ZAYMAX_DESIGN.radius.nested}
              />
              <MotionPressable
                accessibilityRole="button"
                accessibilityLabel={`${item.text}. ${formatJournalDate(item.updatedAt, locale)}`}
                accessibilityHint={t(
                  "Tagebucheintrag bearbeiten",
                  "Edit journal entry",
                  "Edytuj wpis z dziennika",
                )}
                onPress={() => beginEdit(item)}
                style={({ pressed }) => [{ opacity: pressed ? 0.65 : 1 }]}
              >
                <Text className="text-base leading-6 text-foreground">
                  {item.text}
                </Text>
                <Text
                  className="mt-3 text-muted"
                  style={ZAYMAX_DESIGN.typography.caption}
                >
                  {formatJournalDate(item.updatedAt, locale)} ·{" "}
                  {t(
                    "Tippen zum Bearbeiten",
                    "Tap to edit",
                    "Dotknij, aby edytować",
                  )}
                </Text>
              </MotionPressable>
              <View className="mt-4 flex-row items-center justify-between gap-3">
                <MotionPressable
                  accessibilityRole="switch"
                  accessibilityState={{
                    checked: Boolean(item.lockScreenPinned),
                    disabled: Boolean(lockScreenBusyId),
                  }}
                  accessibilityLabel={t(
                    "Notiz für Sperrbildschirm-Widget auswählen",
                    "Select note for Lock Screen widget",
                    "Wybierz notatkę dla widżetu ekranu blokady",
                  )}
                  disabled={Boolean(lockScreenBusyId)}
                  onPress={() => void toggleLockScreenReminder(item)}
                  style={({ pressed }) => ({
                    minHeight: 44,
                    flex: 1,
                    minWidth: 0,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 7,
                    borderRadius: ZAYMAX_DESIGN.radius.round,
                    borderCurve: "continuous",
                    borderWidth: 1,
                    borderColor: item.lockScreenPinned
                      ? colors.primary
                      : colors.border,
                    backgroundColor: item.lockScreenPinned
                      ? `${colors.primary}20`
                      : colors.background,
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    opacity:
                      lockScreenBusyId === item.id ? 0.45 : pressed ? 0.62 : 1,
                  })}
                >
                  <IconSymbol
                    style={{ flexShrink: 0 }}
                    name={item.lockScreenPinned ? "pin.fill" : "note.text"}
                    size={16}
                    color={
                      item.lockScreenPinned ? colors.primary : colors.muted
                    }
                  />
                  <Text
                    style={{
                      flex: 1,
                      minWidth: 0,
                      textAlign: "center",
                      color: item.lockScreenPinned
                        ? colors.primary
                        : colors.foreground,
                      fontSize: 13,
                      lineHeight: 19,
                      fontWeight: "600",
                    }}
                  >
                    {item.lockScreenPinned
                      ? t(
                          "Für Widget ausgewählt",
                          "Selected for widget",
                          "Wybrano do widżetu",
                        )
                      : t(
                          "Im Sperrbildschirm-Widget zeigen",
                          "Show in Lock Screen widget",
                          "Pokaż w widżecie ekranu blokady",
                        )}
                  </Text>
                </MotionPressable>
                <MotionPressable
                  accessibilityRole="button"
                  accessibilityLabel={t(
                    "Tagebucheintrag löschen",
                    "Delete journal entry",
                    "Usuń wpis z dziennika",
                  )}
                  onPress={() => confirmDelete(item)}
                  style={({ pressed }) => ({
                    width: 44,
                    height: 44,
                    flexShrink: 0,
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: ZAYMAX_DESIGN.radius.round,
                    borderCurve: "continuous",
                    borderWidth: 1,
                    borderColor: colors.border,
                    backgroundColor: colors.background,
                    opacity: pressed ? 0.55 : 1,
                  })}
                >
                  <IconSymbol
                    name="trash.fill"
                    size={17}
                    color={colors.error}
                  />
                </MotionPressable>
              </View>
            </View>
          </Animated.View>
        )}
      />

      <Modal
        visible={dayModalVisible}
        transparent
        animationType={reduceMotion ? "none" : "fade"}
        onRequestClose={closeDaySelection}
      >
        <ScrollView
          testID="journal-days-scroll"
          style={{ flex: 1, backgroundColor: ZAYMAX_DESIGN.colors.overlay }}
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: "center",
            paddingHorizontal: 22,
            paddingTop: insets.top + 22,
            paddingBottom: insets.bottom + 22,
          }}
          showsVerticalScrollIndicator={false}
        >
          <View
            accessibilityViewIsModal
            style={{
              width: "100%",
              maxWidth: 480,
              alignSelf: "center",
              position: "relative",
              overflow: "hidden",
              borderRadius: ZAYMAX_DESIGN.radius.hero,
              borderCurve: "continuous",
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: "transparent",
              padding: 20,
            }}
          >
            <GlassMaterial
              raised
              intensity={32}
              radius={ZAYMAX_DESIGN.radius.hero}
            />
            <Text
              className="text-muted"
              style={ZAYMAX_DESIGN.typography.eyebrow}
            >
              {t("TRAININGSWOCHE", "TRAINING WEEK")}
            </Text>
            <Text
              className="mt-2 text-foreground"
              style={ZAYMAX_DESIGN.typography.pageTitle}
            >
              {t("Tage auswählen", "Select days")}
            </Text>
            <Text
              className="mt-2 text-muted"
              style={ZAYMAX_DESIGN.typography.body}
            >
              {t(
                "Wähle alle Tage aus, an denen du normalerweise trainieren möchtest.",
                "Select every day on which you usually want to train.",
              )}
            </Text>
            <Text
              className="mt-2 text-muted"
              style={ZAYMAX_DESIGN.typography.caption}
            >
              {t(
                "Dein erster Serienplan beginnt heute. Spätere Änderungen für deine Serie gelten ab morgen – auch wenn du alle Tage abwählst.",
                "Your first streak plan starts today. Later changes apply to your streak from tomorrow, even if you deselect every day.",
                "Pierwszy plan serii zaczyna się dziś. Późniejsze zmiany obowiązują od jutra, nawet jeśli odznaczysz wszystkie dni.",
              )}
            </Text>
            <View className="mt-5 gap-2">
              {WEEKDAYS.map((day) => {
                const selected = pendingDays.includes(day.value);
                return (
                  <MotionPressable
                    key={day.value}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: selected }}
                    accessibilityLabel={t(day.de, day.en, day.pl)}
                    onPress={() => toggleDay(day.value)}
                    style={({ pressed }) => [
                      {
                        minHeight: 48,
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                        borderRadius: ZAYMAX_DESIGN.radius.nested,
                        borderCurve: "continuous",
                        borderWidth: 1,
                        borderColor: selected ? colors.primary : colors.border,
                        backgroundColor: selected
                          ? colors.primary
                          : colors.background,
                        paddingHorizontal: 14,
                        paddingVertical: 12,
                        gap: 8,
                        opacity: pressed ? 0.65 : 1,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        flex: 1,
                        minWidth: 0,
                        color: selected ? colors.background : colors.foreground,
                        fontWeight: "600",
                      }}
                    >
                      {t(day.de, day.en, day.pl)}
                    </Text>
                    <Text
                      style={{
                        flexShrink: 0,
                        color: selected ? colors.background : colors.muted,
                        fontSize: 16,
                        fontWeight: "700",
                      }}
                    >
                      {selected ? "✓" : ""}
                    </Text>
                  </MotionPressable>
                );
              })}
            </View>
            <MotionPressable
              accessibilityRole="button"
              accessibilityLabel={t(
                "Trainingstage bestätigen",
                "Confirm training days",
              )}
              onPress={() => void confirmDays()}
              style={({ pressed }) => [
                {
                  marginTop: 16,
                  borderRadius: ZAYMAX_DESIGN.radius.round,
                  borderCurve: "continuous",
                  backgroundColor: ZAYMAX_DESIGN.colors.action,
                  paddingVertical: 14,
                  paddingHorizontal: 12,
                  opacity: pressed ? 0.7 : 1,
                },
              ]}
            >
              <Text
                className="text-center text-background"
                style={ZAYMAX_DESIGN.typography.button}
              >
                {t("Auswählen", "Select")}
              </Text>
            </MotionPressable>
            <MotionPressable
              accessibilityRole="button"
              onPress={() => {
                hapticTap();
                closeDaySelection();
              }}
              style={({ pressed }) => [
                {
                  marginTop: 8,
                  paddingVertical: 10,
                  paddingHorizontal: 12,
                  minHeight: 44,
                  opacity: pressed ? 0.55 : 1,
                },
              ]}
            >
              <Text
                className="text-center text-muted"
                style={ZAYMAX_DESIGN.typography.button}
              >
                {t("Abbrechen", "Cancel")}
              </Text>
            </MotionPressable>
          </View>
        </ScrollView>
      </Modal>
    </ScreenContainer>
  );
}

function formatJournalDate(date: string, locale: string) {
  const parsed = new Date(date);
  if (!Number.isFinite(parsed.getTime())) return "—";
  return new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(parsed);
}

const WHITE_CONFETTI = [
  { x: -170, y: 370, rotate: -180 },
  { x: -140, y: 520, rotate: 150 },
  { x: -112, y: 410, rotate: -120 },
  { x: -86, y: 560, rotate: 210 },
  { x: -58, y: 445, rotate: -155 },
  { x: -31, y: 600, rotate: 170 },
  { x: -10, y: 470, rotate: -220 },
  { x: 15, y: 590, rotate: 190 },
  { x: 42, y: 430, rotate: -145 },
  { x: 68, y: 550, rotate: 230 },
  { x: 95, y: 390, rotate: -175 },
  { x: 122, y: 520, rotate: 140 },
  { x: 148, y: 425, rotate: -210 },
  { x: 174, y: 575, rotate: 180 },
] as const;

function WhiteConfetti({ burst }: { burst: number }) {
  return (
    <View
      style={[
        StyleSheet.absoluteFill,
        { zIndex: 50, overflow: "hidden", pointerEvents: "none" },
      ]}
    >
      {WHITE_CONFETTI.map((piece, index) => (
        <WhitePiece
          key={String(burst) + "-" + index}
          index={index}
          {...piece}
        />
      ))}
    </View>
  );
}

function WhitePiece({
  index,
  x,
  y,
  rotate,
}: {
  index: number;
  x: number;
  y: number;
  rotate: number;
}) {
  const travel = useSharedValue(0);
  useEffect(() => {
    travel.value = 0;
    travel.value = withDelay(index * 14, withTiming(1, { duration: 1000 }));
  }, [index, travel]);
  const style = useAnimatedStyle(() => ({
    opacity:
      travel.value < 0.12 ? travel.value * 8.3 : Math.max(0, 1 - travel.value),
    transform: [
      { translateX: x * travel.value },
      { translateY: y * travel.value },
      { rotate: String(rotate * travel.value) + "deg" },
    ],
  }));
  return (
    <Animated.View
      style={[
        {
          position: "absolute",
          left: "50%",
          top: 165,
          width: index % 3 === 0 ? 12 : 8,
          height: index % 3 === 0 ? 12 : 8,
          borderRadius: 999,
          backgroundColor: index % 2 ? "#FFFFFF" : "#CFCFCF",
        },
        style,
      ]}
    />
  );
}
