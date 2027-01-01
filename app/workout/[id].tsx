import { useCallback, useEffect, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Alert } from "@/lib/app-alert";
import { GlassButton } from "@/components/glass-button";
import { CardioFields } from "@/components/cardio-fields";
import { ExerciseGuide } from "@/components/exercise-guide";
import { local } from "@/lib/training-coach";
import { isCardioExercise, validCardioValues } from "@/lib/cardio";
import { MotionPressable } from "@/components/motion-pressable";
import { softFadeIn } from "@/components/motion-presets";
import { ScreenContainer } from "@/components/screen-container";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { ZAYMAX_DESIGN } from "@/constants/zaymax-design";
import {
  emptyExercise,
  getWorkoutDataGeneration,
  loadSettings,
  loadWorkouts,
  resizeRepsPerSet,
  resizeWeightsPerSet,
  runWorkoutDataTask,
  upsertWorkout,
  uid,
  type Exercise,
  type WeightUnit,
  type Workout,
} from "@/lib/workouts";
import { useColors } from "@/hooks/use-colors";
import { useGlassPreferences } from "@/lib/glass-preferences";
import {
  applySetCountDraft,
  normalizeEditorReps,
  normalizeEditorWeightKg,
  normalizeExerciseForSave,
} from "@/lib/workout-editor";
import { hapticSelection, hapticSuccess, hapticTap } from "@/lib/haptics";
import { useLanguage, usesDecimalComma, type AppLanguage } from "@/lib/i18n";

// Native input and Save/Blur callbacks can arrive before React commits a render.
// Keep the exact current draft available without replacing the rendered state.
function useEditorDraft<T>(initial: T | (() => T)) {
  const [value, setValue] = useState(initial);
  const current = useRef(value);
  const update = useCallback((next: T | ((previous: T) => T)) => {
    current.current =
      typeof next === "function"
        ? (next as (previous: T) => T)(current.current)
        : next;
    setValue(current.current);
  }, []);
  return [value, update, current] as const;
}

type ExercisePatch =
  | Partial<Exercise>
  | ((current: Exercise) => Partial<Exercise>);

export default function WorkoutEditorScreen() {
  const colors = useColors("dark");
  const { reduceMotion } = useGlassPreferences();
  const { language, t } = useLanguage();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const isNew = id === "new";
  const [title, setTitle, titleRef] = useEditorDraft(
    t("Mein Workout", "My Workout"),
  );
  const [exercises, setExercises, exercisesRef] = useEditorDraft<Exercise[]>([
    emptyExercise(),
  ]);
  const [setCountDrafts, setSetCountDrafts, setCountDraftsRef] = useEditorDraft<
    Record<string, string>
  >({});
  const [weightUnit, setWeightUnit] = useState<WeightUnit>("kg");
  const [loaded, setLoaded] = useState(false);
  const [loadIssue, setLoadIssue] = useState<"missing" | "failed" | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const dataGeneration = useRef(getWorkoutDataGeneration());
  const viewActive = useRef(true);
  const viewGeneration = useRef(0);

  useFocusEffect(
    useCallback(() => {
      viewActive.current = true;
      setSaving(savingRef.current);
      return () => {
        viewActive.current = false;
        viewGeneration.current += 1;
      };
      // A reused route id must invalidate pending UI results, even while focused.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id]),
  );

  useEffect(() => {
    if (
      isNew &&
      (title === "Mein Workout" ||
        title === "My Workout" ||
        title === "Mój trening")
    ) {
      setTitle(t("Mein Workout", "My Workout"));
    }
  }, [isNew, language, t, title, setTitle]);

  useEffect(() => {
    let mounted = true;
    const expectedGeneration = getWorkoutDataGeneration();
    dataGeneration.current = expectedGeneration;
    setSetCountDrafts({});
    void (async () => {
      try {
        const settings = await loadSettings();
        if (!mounted) return;
        setWeightUnit(settings.weightUnit);
        if (!isNew && id) {
          const existing = (await runWorkoutDataTask(loadWorkouts)).find(
            (item) => item.id === id,
          );
          if (!mounted) return;
          if (expectedGeneration !== getWorkoutDataGeneration()) {
            setLoadIssue("failed");
            return;
          }
          if (!existing) {
            setLoadIssue("missing");
            return;
          }
          setTitle(existing.title);
          setExercises(existing.exercises);
        }
      } catch {
        if (mounted) setLoadIssue("failed");
      } finally {
        if (mounted) setLoaded(true);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [id, isNew, setTitle, setExercises, setSetCountDrafts]);
  function updateExercise(exerciseId: string, patch: ExercisePatch) {
    if (savingRef.current) return;
    setExercises((current) =>
      current.map((item) =>
        item.id === exerciseId
          ? { ...item, ...(typeof patch === "function" ? patch(item) : patch) }
          : item,
      ),
    );
  }
  function commitSetCount(exercise: Exercise) {
    if (savingRef.current) return;
    const draft = setCountDraftsRef.current[exercise.id];
    setExercises((current) =>
      current.map((item) =>
        item.id === exercise.id ? applySetCountDraft(item, draft) : item,
      ),
    );
    // Retain the normalized draft so a save in the same event cannot lose it.
    setSetCountDrafts((current) => ({
      ...current,
      [exercise.id]: String(
        exercisesRef.current.find((item) => item.id === exercise.id)?.sets ??
          exercise.sets,
      ),
    }));
  }
  function removeExercise(exerciseId: string) {
    if (savingRef.current) return;
    setExercises((current) =>
      current.length > 1
        ? current.filter((item) => item.id !== exerciseId)
        : current,
    );
  }
  function moveExercise(exerciseId: string, direction: -1 | 1) {
    if (savingRef.current) return;
    setExercises((current) => {
      const from = current.findIndex((item) => item.id === exerciseId);
      const to = from + direction;
      if (from < 0 || to < 0 || to >= current.length) return current;
      const next = [...current];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  }
  async function save(completed = false) {
    if (savingRef.current || loadIssue || !viewActive.current) return;
    if (
      exercisesRef.current.some(
        (item) => isCardioExercise(item) && !validCardioValues(item.cardio),
      )
    ) {
      Alert.alert(
        t("Cardio-Werte prüfen", "Check cardio values", "Sprawdź dane cardio"),
        t(
          "Bitte korrigiere die markierten Felder. Strecke, Tempo und Steigung sind optional.",
          "Please correct the marked fields. Distance, speed and incline are optional.",
          "Popraw zaznaczone pola. Dystans, prędkość i nachylenie są opcjonalne.",
        ),
      );
      return;
    }
    const valid = exercisesRef.current
      .map((item) =>
        applySetCountDraft(item, setCountDraftsRef.current[item.id]),
      )
      .map(normalizeExerciseForSave)
      .filter((item) => item.name.trim());
    const currentTitle = titleRef.current.trim();
    if (!currentTitle || !valid.length) {
      Alert.alert(
        t("Workout noch leer", "Workout is still empty"),
        t(
          "Gib deinem Workout einen Namen und füge mindestens eine Übung hinzu.",
          "Name your workout and add at least one exercise.",
        ),
      );
      return;
    }
    if (
      valid.some(
        (item) =>
          !isCardioExercise(item) &&
          (item.sets < 1 ||
            resizeRepsPerSet(item, item.sets).some((reps) => reps < 1)),
      )
    ) {
      Alert.alert(
        t("Sätze prüfen", "Check your sets"),
        t(
          "Trage für jeden Satz mindestens eine Wiederholung ein.",
          "Enter at least one repetition for every set.",
        ),
      );
      return;
    }
    savingRef.current = true;
    setSaving(true);
    const expectedGeneration = dataGeneration.current;
    const expectedView = viewGeneration.current;
    const canPresentResult = () =>
      viewActive.current && viewGeneration.current === expectedView;
    try {
      const now = new Date().toISOString();
      const next: Workout = {
        id: isNew ? uid() : id!,
        title: currentTitle,
        exercises: valid,
        createdAt: now,
        updatedAt: now,
        completedAt: completed ? now : undefined,
      };
      const result = await upsertWorkout(next, {
        mustExist: !isNew,
        expectedGeneration,
      });
      // The requested write may finish after Back or a different route gained
      // focus. It must not navigate or show dialogs over that newer screen.
      if (!canPresentResult()) return;
      if (result.status === "missing") {
        setLoadIssue("missing");
        return;
      }
      if (result.status !== "saved") {
        Alert.alert(
          t(
            "Workout nicht gespeichert",
            "Workout not saved",
            "Nie zapisano treningu",
          ),
          result.status === "active"
            ? t(
                "Dieses Workout wird gerade trainiert. Beende oder verwirf die laufende Einheit, bevor du den Plan speicherst.",
                "This workout is currently active. Finish or discard the session before saving the plan.",
                "Ten trening jest teraz aktywny. Zakończ lub odrzuć sesję przed zapisaniem planu.",
              )
            : t(
                "Dieses Workout ist inzwischen geschützt. Entferne den Schutz auf der Startseite, bevor du den Plan speicherst.",
                "This workout is now protected. Remove its protection on Home before saving the plan.",
                "Ten trening jest teraz chroniony. Wyłącz ochronę na ekranie głównym przed zapisaniem planu.",
              ),
        );
        return;
      }
      hapticSuccess();
      router.replace("/");
    } catch {
      if (!canPresentResult()) return;
      Alert.alert(
        t(
          "Workout konnte nicht gespeichert werden",
          "Workout could not be saved",
          "Nie udało się zapisać treningu",
        ),
        t(
          "Bitte versuche es erneut. Deine Eingaben bleiben geöffnet.",
          "Please try again. Your entries will stay open.",
          "Spróbuj ponownie. Wprowadzone dane pozostaną otwarte.",
        ),
      );
    } finally {
      savingRef.current = false;
      if (viewActive.current) setSaving(false);
    }
  }
  if (!loaded)
    return (
      <ScreenContainer className="items-center justify-center">
        <Text style={{ ...ZAYMAX_DESIGN.typography.body, color: colors.muted }}>
          {t("Workout wird geladen …", "Loading workout …")}
        </Text>
      </ScreenContainer>
    );
  if (loadIssue)
    return (
      <ScreenContainer className="items-center justify-center px-7">
        <IconSymbol
          name="exclamationmark.triangle.fill"
          size={32}
          color={colors.muted}
        />
        <Text
          accessibilityRole="header"
          style={{
            ...ZAYMAX_DESIGN.typography.sectionTitle,
            marginTop: 16,
            color: colors.foreground,
            textAlign: "center",
          }}
        >
          {loadIssue === "missing"
            ? t(
                "Workout nicht gefunden",
                "Workout not found",
                "Nie znaleziono treningu",
              )
            : t(
                "Workout konnte nicht geladen werden",
                "Workout could not be loaded",
                "Nie udało się wczytać treningu",
              )}
        </Text>
        <Text
          style={{
            ...ZAYMAX_DESIGN.typography.body,
            marginTop: 8,
            color: colors.muted,
            textAlign: "center",
          }}
        >
          {t(
            "Kehre zur Startseite zurück und öffne das Workout erneut.",
            "Return to the home screen and open the workout again.",
            "Wróć do ekranu głównego i ponownie otwórz trening.",
          )}
        </Text>
        <MotionPressable
          pressFeel="emphasis"
          accessibilityRole="button"
          onPress={() => {
            hapticTap();
            router.replace("/");
          }}
          style={({ pressed }) => ({
            marginTop: 24,
            minWidth: 190,
            minHeight: 52,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: ZAYMAX_DESIGN.radius.round,
            borderCurve: "continuous",
            backgroundColor: ZAYMAX_DESIGN.colors.action,
            paddingHorizontal: 20,
            opacity: pressed ? 0.82 : 1,
          })}
        >
          <Text
            style={{
              ...ZAYMAX_DESIGN.typography.button,
              color: ZAYMAX_DESIGN.colors.onAction,
            }}
          >
            {t("Zur Startseite", "Go to home", "Wróć do strony głównej")}
          </Text>
        </MotionPressable>
      </ScreenContainer>
    );
  return (
    <ScreenContainer className="px-5" containerClassName="bg-background">
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        className="flex-1"
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={
            Platform.OS === "ios" ? "interactive" : "on-drag"
          }
          // KeyboardAvoidingView already reserves the keyboard's height.
          automaticallyAdjustKeyboardInsets={false}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 24 }}
        >
          <View
            style={{
              paddingTop: 12,
              paddingBottom: 16,
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
            }}
          >
            <GlassButton
              accessibilityRole="button"
              accessibilityLabel={t("Zurück", "Back")}
              onPress={() => {
                hapticTap();
                router.back();
              }}
              surfaceStyle={{
                width: 44,
                height: 44,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <IconSymbol
                name="chevron.left"
                size={20}
                color={colors.foreground}
              />
            </GlassButton>
            <Text
              accessibilityRole="header"
              style={{
                ...ZAYMAX_DESIGN.typography.pageTitle,
                flex: 1,
                minWidth: 0,
                color: colors.foreground,
              }}
            >
              {isNew
                ? t("Neues Workout", "New workout")
                : t("Workout bearbeiten", "Edit workout")}
            </Text>
          </View>
          <Animated.View
            entering={softFadeIn(reduceMotion)}
            style={{
              borderRadius: ZAYMAX_DESIGN.radius.card,
              borderCurve: "continuous",
              backgroundColor: ZAYMAX_DESIGN.colors.surface,
              padding: 16,
            }}
          >
            <Text
              style={{
                ...ZAYMAX_DESIGN.typography.caption,
                color: colors.muted,
              }}
            >
              {t("Name", "Name", "Nazwa")}
            </Text>
            <TextInput
              accessibilityLabel={t(
                "Workout-Name",
                "Workout name",
                "Nazwa treningu",
              )}
              value={title}
              editable={!saving}
              onChangeText={(value) => {
                if (!savingRef.current) setTitle(value);
              }}
              placeholder={t("z. B. Push Day", "e.g. Push Day")}
              placeholderTextColor={colors.muted}
              returnKeyType="done"
              style={{
                marginTop: 8,
                minHeight: 52,
                color: colors.foreground,
                backgroundColor: ZAYMAX_DESIGN.colors.surfaceSoft,
                borderRadius: ZAYMAX_DESIGN.radius.input,
                borderCurve: "continuous",
                paddingHorizontal: 14,
                paddingVertical: 10,
                fontSize: 22,
                lineHeight: 28,
                fontWeight: "600",
              }}
            />
          </Animated.View>
          <View
            style={{
              marginTop: 28,
              marginBottom: 4,
              paddingHorizontal: 4,
              flexDirection: "row",
              alignItems: "baseline",
              justifyContent: "space-between",
              gap: 12,
            }}
          >
            <Text
              accessibilityRole="header"
              style={{
                ...ZAYMAX_DESIGN.typography.sectionTitle,
                flexShrink: 1,
                color: colors.foreground,
              }}
            >
              {t("Übungen", "Exercises", "Ćwiczenia")}
            </Text>
            <Text
              style={{
                ...ZAYMAX_DESIGN.typography.caption,
                flexShrink: 1,
                textAlign: "right",
                color: colors.muted,
              }}
            >
              {exercises.length}{" "}
              {exercises.length === 1
                ? t("Übung", "exercise", "ćwiczenie")
                : t("Übungen", "exercises", "ćwiczenia")}
            </Text>
          </View>
          {exercises.map((exercise, index) => (
            <ExerciseCard
              key={exercise.id}
              exercise={exercise}
              index={index}
              total={exercises.length}
              colors={colors}
              unit={weightUnit}
              disabled={saving}
              reduceMotion={reduceMotion}
              setCountText={
                setCountDrafts[exercise.id] ?? String(exercise.sets)
              }
              onSetCountTextChange={(text) => {
                if (savingRef.current) return;
                setSetCountDrafts((current) => ({
                  ...current,
                  [exercise.id]: text,
                }));
              }}
              onSetCountCommit={() => commitSetCount(exercise)}
              onChange={(patch) => updateExercise(exercise.id, patch)}
              onRemove={() => removeExercise(exercise.id)}
              onMoveUp={() => moveExercise(exercise.id, -1)}
              onMoveDown={() => moveExercise(exercise.id, 1)}
            />
          ))}
          <MotionPressable
            accessibilityRole="button"
            accessibilityLabel={t(
              "Übung hinzufügen",
              "Add exercise",
              "Dodaj ćwiczenie",
            )}
            accessibilityState={{ disabled: saving }}
            disabled={saving}
            onPress={() => {
              if (savingRef.current) return;
              hapticTap();
              setExercises((current) => [...current, emptyExercise()]);
            }}
            style={({ pressed }) => ({
              marginTop: 12,
              minHeight: 56,
              paddingHorizontal: 16,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              borderRadius: ZAYMAX_DESIGN.radius.card,
              borderCurve: "continuous",
              borderWidth: 1,
              borderStyle: "dashed",
              borderColor: ZAYMAX_DESIGN.colors.borderStrong,
              opacity: saving ? 0.45 : pressed ? 0.6 : 1,
            })}
          >
            <IconSymbol
              name="plus"
              size={18}
              color={ZAYMAX_DESIGN.colors.accent}
            />
            <Text
              style={{
                ...ZAYMAX_DESIGN.typography.body,
                fontWeight: "500",
                color: ZAYMAX_DESIGN.colors.accent,
              }}
            >
              {t("Übung hinzufügen", "Add exercise", "Dodaj ćwiczenie")}
            </Text>
          </MotionPressable>
          <MotionPressable
            accessibilityRole="button"
            accessibilityLabel={t(
              "Speichern und als abgeschlossen markieren",
              "Save and mark as completed",
              "Zapisz i oznacz jako ukończony",
            )}
            accessibilityState={{ disabled: saving }}
            disabled={saving}
            onPress={() => void save(true)}
            style={({ pressed }) => ({
              marginTop: 20,
              minHeight: 44,
              alignSelf: "center",
              paddingHorizontal: 16,
              alignItems: "center",
              justifyContent: "center",
              opacity: saving ? 0.45 : pressed ? 0.55 : 1,
            })}
          >
            <Text
              style={{
                ...ZAYMAX_DESIGN.typography.body,
                fontWeight: "500",
                color: colors.muted,
                textAlign: "center",
              }}
            >
              {t("Als abgeschlossen markieren", "Mark as completed")}
            </Text>
          </MotionPressable>
        </ScrollView>
        <View
          testID="editor-save-bar"
          style={{
            paddingTop: 10,
            paddingBottom: Math.max(insets.bottom, 12),
            backgroundColor: ZAYMAX_DESIGN.colors.background,
          }}
        >
          <MotionPressable
            testID="editor-save"
            pressFeel="emphasis"
            accessibilityRole="button"
            accessibilityState={{ disabled: saving, busy: saving }}
            disabled={saving}
            onPress={() => void save(false)}
            style={({ pressed }) => ({
              minHeight: 54,
              paddingHorizontal: 16,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: ZAYMAX_DESIGN.radius.round,
              borderCurve: "continuous",
              backgroundColor: ZAYMAX_DESIGN.colors.action,
              opacity: saving ? 0.6 : pressed ? 0.82 : 1,
            })}
          >
            <Text
              style={{
                ...ZAYMAX_DESIGN.typography.button,
                color: ZAYMAX_DESIGN.colors.onAction,
                textAlign: "center",
              }}
            >
              {saving
                ? t("Wird gespeichert …", "Saving …")
                : t("Workout speichern", "Save workout")}
            </Text>
          </MotionPressable>
        </View>
      </KeyboardAvoidingView>
    </ScreenContainer>
  );
}

function ExerciseCard({
  exercise,
  index,
  total,
  colors,
  unit,
  disabled = false,
  reduceMotion = true,
  setCountText,
  onSetCountTextChange,
  onSetCountCommit,
  onChange,
  onRemove,
  onMoveUp,
  onMoveDown,
}: {
  exercise: Exercise;
  index: number;
  total: number;
  colors: any;
  unit: WeightUnit;
  disabled?: boolean;
  reduceMotion?: boolean;
  setCountText: string;
  onSetCountTextChange: (text: string) => void;
  onSetCountCommit: () => void;
  onChange: (patch: ExercisePatch) => void;
  onRemove: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
}) {
  const { language, t } = useLanguage();
  return (
    <Animated.View
      entering={softFadeIn(reduceMotion)}
      style={{
        width: "100%",
        flexShrink: 0,
        marginTop: 8,
        borderRadius: ZAYMAX_DESIGN.radius.card,
        borderCurve: "continuous",
        backgroundColor: ZAYMAX_DESIGN.colors.surface,
        paddingHorizontal: 14,
        paddingTop: 6,
        paddingBottom: 14,
      }}
    >
      <View
        style={{
          minHeight: 44,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 6,
        }}
      >
        <Text
          style={{
            ...ZAYMAX_DESIGN.typography.caption,
            flexShrink: 1,
            paddingHorizontal: 2,
            color: colors.muted,
          }}
        >
          {t("Übung", "Exercise", "Ćwiczenie")} {index + 1}
        </Text>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 10,
            minHeight: 44,
          }}
        >
          <ExerciseMoveButton
            direction="up"
            disabled={disabled || index === 0}
            label={t(
              "Übung nach oben verschieben",
              "Move exercise up",
              "Przesuń ćwiczenie w górę",
            )}
            onPress={onMoveUp}
            colors={colors}
          />
          <ExerciseMoveButton
            direction="down"
            disabled={disabled || index === total - 1}
            label={t(
              "Übung nach unten verschieben",
              "Move exercise down",
              "Przesuń ćwiczenie w dół",
            )}
            onPress={onMoveDown}
            colors={colors}
          />
          {total > 1 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("Übung löschen", "Delete exercise")}
              accessibilityState={{ disabled }}
              disabled={disabled}
              hitSlop={5}
              onPress={() => {
                hapticSelection();
                onRemove();
              }}
              style={({ pressed }) => ({
                width: 34,
                height: 34,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: ZAYMAX_DESIGN.radius.round,
                borderCurve: "continuous",
                opacity: disabled ? 0.35 : pressed ? 0.55 : 1,
              })}
            >
              <IconSymbol
                name="trash.fill"
                size={17}
                color={ZAYMAX_DESIGN.colors.danger}
              />
            </Pressable>
          ) : null}
        </View>
      </View>
      <View
        accessibilityRole="radiogroup"
        style={{
          flexDirection: "row",
          gap: 4,
          padding: 4,
          marginBottom: 10,
          borderRadius: ZAYMAX_DESIGN.radius.round,
          borderCurve: "continuous",
          backgroundColor: ZAYMAX_DESIGN.colors.surfaceSoft,
        }}
      >
        {(["strength", "cardio"] as const).map((kind) => {
          const selected = (exercise.kind ?? "strength") === kind;
          return (
            <MotionPressable
              key={kind}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected, selected, disabled }}
              disabled={disabled}
              onPress={() => {
                hapticSelection();
                onChange({
                  kind,
                  ...(kind === "cardio" && !exercise.cardio
                    ? { cardio: { durationSeconds: 0 } }
                    : {}),
                });
              }}
              style={{
                flex: 1,
                minHeight: 44,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: ZAYMAX_DESIGN.radius.round,
                borderCurve: "continuous",
                backgroundColor: selected
                  ? ZAYMAX_DESIGN.colors.surfaceRaised
                  : "transparent",
              }}
            >
              <Text
                style={{
                  color: selected ? colors.foreground : colors.muted,
                  fontSize: 15,
                  fontWeight: selected ? "600" : "400",
                }}
              >
                {kind === "cardio"
                  ? "Cardio"
                  : t("Kraft", "Strength", "Siłowe")}
              </Text>
            </MotionPressable>
          );
        })}
      </View>
      <TextInput
        accessibilityLabel={t(
          `Übung ${index + 1}: Name`,
          `Exercise ${index + 1}: name`,
          `Ćwiczenie ${index + 1}: nazwa`,
        )}
        value={exercise.name}
        editable={!disabled}
        onChangeText={(value) => onChange({ name: value })}
        placeholder={t(
          "Übungsname, z. B. Bankdrücken",
          "Exercise name, e.g. Bench Press",
        )}
        placeholderTextColor={colors.muted}
        style={{
          minHeight: 48,
          marginTop: 2,
          borderRadius: ZAYMAX_DESIGN.radius.input,
          borderCurve: "continuous",
          paddingHorizontal: 13,
          paddingVertical: 10,
          color: colors.foreground,
          backgroundColor: ZAYMAX_DESIGN.colors.surfaceSoft,
          fontSize: 17,
          fontWeight: "600",
        }}
      />
      <ExerciseGuide
        name={exercise.name}
        kind={exercise.kind}
        allowLibrary
        disabled={disabled}
        onSelect={(item) =>
          onChange((current) => ({
            // Catalog selection replaces the exercise, so its old records must
            // not be treated as performance on the newly selected movement.
            id: uid(),
            name: local(item.name, language),
            note: local(item.cue, language),
            weightKg: undefined,
            weightsPerSetKg: Array(current.sets).fill(null),
            ...(isCardioExercise(current)
              ? {
                  cardio: {
                    durationSeconds: current.cardio?.durationSeconds ?? 0,
                  },
                }
              : {}),
          }))
        }
      />
      {isCardioExercise(exercise) ? (
        <>
          <CardioFields
            id={exercise.id}
            planned
            value={exercise.cardio ?? { durationSeconds: 0 }}
            disabled={disabled}
            onChange={(patch) =>
              onChange((current) => ({
                cardio: { durationSeconds: 0, ...current.cardio, ...patch },
              }))
            }
          />
          <Text style={{ color: colors.muted, fontSize: 13, marginTop: 10 }}>
            {t(
              "Ohne Zieldauer trainierst du mit der Stoppuhr. Strecke, Tempo und Steigung sind optional.",
              "Without a target time, use the stopwatch. Distance, speed and incline are optional.",
              "Bez docelowego czasu użyj stopera. Dystans, prędkość i nachylenie są opcjonalne.",
            )}
          </Text>
        </>
      ) : (
        <>
          <View
            style={{
              width: 88,
              marginTop: 12,
              alignSelf: "flex-start",
              flexShrink: 0,
            }}
          >
            <NumberField
              label={t("Sätze", "Sets", "Serie")}
              value={setCountText}
              onChange={onSetCountTextChange}
              onCommit={onSetCountCommit}
              colors={colors}
              disabled={disabled}
            />
          </View>
          <View
            style={{
              width: "100%",
              marginTop: 12,
              flexShrink: 0,
            }}
          >
            {resizeRepsPerSet(exercise, exercise.sets).map((reps, setIndex) => (
              <SetDetailRow
                key={setIndex}
                setNumber={setIndex + 1}
                reps={reps}
                weightKg={
                  resizeWeightsPerSet(exercise, exercise.sets)[setIndex]
                }
                unit={unit}
                colors={colors}
                disabled={disabled}
                onRepsChange={(value) => {
                  onChange((current) => {
                    const repsPerSet = resizeRepsPerSet(current, current.sets);
                    if (setIndex >= repsPerSet.length) return {};
                    repsPerSet[setIndex] = normalizeEditorReps(value);
                    return { reps: repsPerSet[0] ?? 0, repsPerSet };
                  });
                }}
                onWeightChange={(value) => {
                  onChange((current) => {
                    const weightsPerSetKg = resizeWeightsPerSet(
                      current,
                      current.sets,
                    );
                    if (setIndex >= weightsPerSetKg.length) return {};
                    weightsPerSetKg[setIndex] =
                      normalizeEditorWeightKg(value, unit) || null;
                    return {
                      weightKg: weightsPerSetKg[0] ?? undefined,
                      weightsPerSetKg,
                    };
                  });
                }}
              />
            ))}
          </View>
        </>
      )}
    </Animated.View>
  );
}

function ExerciseMoveButton({
  direction,
  disabled,
  label,
  onPress,
  colors,
}: {
  direction: "up" | "down";
  disabled: boolean;
  label: string;
  onPress: () => void;
  colors: any;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      hitSlop={5}
      disabled={disabled}
      onPress={() => {
        hapticSelection();
        onPress();
      }}
      style={({ pressed }) => ({
        width: 34,
        height: 34,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: ZAYMAX_DESIGN.radius.round,
        borderCurve: "continuous",
        backgroundColor: disabled
          ? "transparent"
          : ZAYMAX_DESIGN.colors.surfaceRaised,
        opacity: disabled ? 0.3 : pressed ? 0.55 : 1,
      })}
    >
      <IconSymbol
        name={direction === "up" ? "arrow.up" : "arrow.down"}
        size={20}
        color={disabled ? colors.muted : colors.foreground}
      />
    </Pressable>
  );
}

function NumberField({
  label,
  value,
  onChange,
  onCommit,
  colors,
  disabled = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onCommit: () => void;
  colors: any;
  disabled?: boolean;
}) {
  return (
    <View style={{ width: "100%", flexShrink: 0 }}>
      <Text
        style={{
          ...ZAYMAX_DESIGN.typography.caption,
          marginBottom: 4,
          color: colors.muted,
        }}
      >
        {label}
      </Text>
      <TextInput
        value={value}
        editable={!disabled}
        accessibilityLabel={label}
        selectTextOnFocus
        maxLength={2}
        onChangeText={(text) => onChange(text.replace(/[^0-9]/g, ""))}
        onBlur={onCommit}
        onSubmitEditing={onCommit}
        keyboardType="number-pad"
        placeholder="—"
        placeholderTextColor={colors.muted}
        style={{
          width: "100%",
          minHeight: 44,
          borderRadius: ZAYMAX_DESIGN.radius.input,
          borderCurve: "continuous",
          paddingVertical: 8,
          textAlign: "center",
          color: colors.foreground,
          backgroundColor: ZAYMAX_DESIGN.colors.surfaceSoft,
          fontSize: 17,
          fontWeight: "600",
          fontVariant: ["tabular-nums"],
        }}
      />
    </View>
  );
}
function SetDetailRow({
  setNumber,
  reps,
  weightKg,
  unit,
  onRepsChange,
  onWeightChange,
  colors,
  disabled = false,
}: {
  setNumber: number;
  reps: number;
  weightKg: number | null | undefined;
  unit: WeightUnit;
  onRepsChange: (value: number) => void;
  onWeightChange: (value: number) => void;
  colors: any;
  disabled?: boolean;
}) {
  const { t } = useLanguage();
  const { width, fontScale } = useWindowDimensions();
  const compact = width < 360 || fontScale > 1.3;
  const stackValues = fontScale > 1.3;
  // In the roomy row layout the first row's labels act as column headers.
  const showLabels = compact || setNumber === 1;
  const shownWeight = weightKg
    ? Number((unit === "lbs" ? weightKg * 2.20462 : weightKg).toFixed(2))
    : 0;
  const labelStyle = {
    ...ZAYMAX_DESIGN.typography.caption,
    marginBottom: 4,
    color: colors.muted,
  };
  return (
    <View
      testID="editor-set-row"
      style={{
        width: "100%",
        minWidth: 0,
        flexDirection: "row",
        flexWrap: compact ? "wrap" : "nowrap",
        alignItems: "flex-end",
        gap: 8,
        borderTopWidth: setNumber === 1 ? 0 : StyleSheet.hairlineWidth,
        borderTopColor: colors.border,
        paddingHorizontal: 0,
        paddingVertical: 8,
      }}
    >
      <View
        style={{
          width: compact ? "100%" : 44,
          paddingBottom: compact ? 0 : 11,
          flexDirection: compact ? "row" : "column",
          alignItems: compact ? "center" : undefined,
          gap: compact ? 6 : 0,
        }}
      >
        {showLabels ? (
          <Text style={{ ...labelStyle, marginBottom: compact ? 0 : 4 }}>
            {t("Satz", "Set", "Seria")}
          </Text>
        ) : null}
        <Text
          style={{
            color: colors.foreground,
            fontSize: 17,
            lineHeight: 22,
            fontWeight: "600",
            fontVariant: ["tabular-nums"],
          }}
        >
          {String(setNumber).padStart(2, "0")}
        </Text>
      </View>
      <View
        style={{
          flexGrow: 1,
          flexBasis: stackValues ? "100%" : 0,
          minWidth: 0,
        }}
      >
        {showLabels ? (
          <Text style={labelStyle}>{t("Wdh.", "Reps", "Powt.")}</Text>
        ) : null}
        <TextInput
          accessibilityLabel={t(
            `Satz ${setNumber}: Wiederholungen`,
            `Set ${setNumber}: repetitions`,
            `Seria ${setNumber}: powtórzenia`,
          )}
          value={reps ? String(reps) : ""}
          editable={!disabled}
          onChangeText={(text) =>
            onRepsChange(Number(text.replace(/[^0-9]/g, "")) || 0)
          }
          keyboardType="number-pad"
          placeholder="—"
          placeholderTextColor={colors.muted}
          style={{
            width: "100%",
            minHeight: 44,
            borderRadius: ZAYMAX_DESIGN.radius.input,
            borderCurve: "continuous",
            paddingVertical: 8,
            textAlign: "center",
            color: colors.foreground,
            backgroundColor: ZAYMAX_DESIGN.colors.surfaceSoft,
            fontSize: 17,
            fontWeight: "600",
            fontVariant: ["tabular-nums"],
          }}
        />
      </View>
      <View
        style={{
          flexGrow: 1,
          flexBasis: stackValues ? "100%" : 0,
          minWidth: 0,
        }}
      >
        {showLabels ? (
          <Text style={labelStyle}>
            {unit} · {t("optional", "optional", "opcjonalnie")}
          </Text>
        ) : null}
        <DecimalWeightInput
          accessibilityLabel={t(
            `Satz ${setNumber}: Gewicht in ${unit}`,
            `Set ${setNumber}: weight in ${unit}`,
            `Seria ${setNumber}: ciężar w ${unit}`,
          )}
          value={shownWeight}
          onChange={onWeightChange}
          colors={colors}
          disabled={disabled}
        />
      </View>
    </View>
  );
}

function DecimalWeightInput({
  accessibilityLabel,
  value,
  onChange,
  colors,
  disabled = false,
}: {
  accessibilityLabel: string;
  value: number;
  onChange: (value: number) => void;
  colors: any;
  disabled?: boolean;
}) {
  const { language } = useLanguage();
  const [draft, setDraft] = useState(() =>
    formatDecimalWeight(value, language),
  );
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) setDraft(formatDecimalWeight(value, language));
  }, [focused, language, value]);

  return (
    <TextInput
      accessibilityLabel={accessibilityLabel}
      value={draft}
      editable={!disabled}
      selectTextOnFocus
      maxLength={8}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        setDraft(formatDecimalWeight(value, language));
      }}
      onChangeText={(text) => {
        const sanitized = text.replace(",", ".").replace(/[^0-9.]/g, "");
        const [whole = "", ...decimalParts] = sanitized.split(".");
        const normalized = decimalParts.length
          ? `${whole}.${decimalParts.join("").slice(0, 2)}`
          : whole;
        setDraft(
          normalized.replace(".", usesDecimalComma(language) ? "," : "."),
        );
        if (!normalized) {
          onChange(0);
          return;
        }
        const parsed = Number(normalized);
        if (Number.isFinite(parsed)) onChange(parsed);
      }}
      keyboardType="decimal-pad"
      placeholder="—"
      placeholderTextColor={colors.muted}
      style={{
        width: "100%",
        minHeight: 44,
        borderRadius: ZAYMAX_DESIGN.radius.input,
        borderCurve: "continuous",
        paddingVertical: 8,
        textAlign: "center",
        color: colors.foreground,
        backgroundColor: ZAYMAX_DESIGN.colors.surfaceSoft,
        fontSize: 17,
        fontWeight: "600",
        fontVariant: ["tabular-nums"],
      }}
    />
  );
}

function formatDecimalWeight(value: number, language: AppLanguage) {
  return value
    ? String(Number(value.toFixed(2))).replace(
        ".",
        usesDecimalComma(language) ? "," : ".",
      )
    : "";
}
