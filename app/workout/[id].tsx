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
import Animated, { FadeIn } from "react-native-reanimated";

import { GlassMaterial } from "@/components/glass-material";
import { Alert } from "@/lib/app-alert";
import { GoldAccent } from "@/components/gold-accent";
import { GlassButton } from "@/components/glass-button";
import { MotionPressable } from "@/components/motion-pressable";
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
          item.sets < 1 ||
          resizeRepsPerSet(item, item.sets).some((reps) => reps < 1),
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
        <Text className="text-muted">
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
        <Text className="mt-4 text-center text-2xl font-semibold text-foreground">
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
        <Text className="mt-2 text-center text-sm leading-5 text-muted">
          {t(
            "Kehre zur Startseite zurück und öffne das Workout erneut.",
            "Return to the home screen and open the workout again.",
            "Wróć do ekranu głównego i ponownie otwórz trening.",
          )}
        </Text>
        <Pressable
          onPress={() => {
            hapticTap();
            router.replace("/");
          }}
          style={({ pressed }) => ({
            marginTop: 20,
            minWidth: 190,
            alignItems: "center",
            borderRadius: ZAYMAX_DESIGN.radius.round,
            borderCurve: "continuous",
            backgroundColor: ZAYMAX_DESIGN.colors.action,
            paddingVertical: 14,
            paddingHorizontal: 20,
            opacity: pressed ? 0.75 : 1,
          })}
        >
          <Text className="font-semibold text-background">
            {t("Zur Startseite", "Go to home", "Wróć do strony głównej")}
          </Text>
        </Pressable>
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
          contentContainerStyle={{ paddingBottom: 40 }}
        >
          <View className="flex-row items-center pt-3 pb-6">
            <GlassButton
              accessibilityRole="button"
              accessibilityLabel={t("Zurück", "Back")}
              onPress={() => {
                hapticTap();
                router.back();
              }}
              style={{ marginRight: 8 }}
              surfaceStyle={{
                width: 44,
                height: 44,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <IconSymbol
                name="chevron.right"
                size={22}
                color={colors.foreground}
                style={{ transform: [{ rotate: "180deg" }] }}
              />
            </GlassButton>
            <View className="flex-1">
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
              >
                <Text
                  className="text-muted"
                  style={{ ...ZAYMAX_DESIGN.typography.eyebrow, flexShrink: 1 }}
                >
                  {t("WORKOUT-EDITOR", "WORKOUT BUILDER")}
                </Text>
                <GoldAccent />
              </View>
              <Text
                className="mt-1 text-foreground"
                style={ZAYMAX_DESIGN.typography.pageTitle}
              >
                {isNew
                  ? t("Neues Workout", "New workout")
                  : t("Workout bearbeiten", "Edit workout")}
              </Text>
            </View>
          </View>
          <Animated.View
            entering={
              reduceMotion
                ? undefined
                : FadeIn.duration(ZAYMAX_DESIGN.motion.quick)
            }
            className="bg-surface"
            style={{
              position: "relative",
              overflow: "hidden",
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: colors.border,
              borderRadius: ZAYMAX_DESIGN.radius.card,
              borderCurve: "continuous",
              backgroundColor: "transparent",
              padding: ZAYMAX_DESIGN.spacing.card,
              ...ZAYMAX_DESIGN.shadow,
            }}
          >
            <GlassMaterial intensity={26} />
            <Text
              className="text-muted"
              style={ZAYMAX_DESIGN.typography.eyebrow}
            >
              {t("Name", "Name")}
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
              style={{
                marginTop: 10,
                minHeight: 48,
                color: colors.foreground,
                backgroundColor: ZAYMAX_DESIGN.colors.surfaceSoft,
                borderColor: colors.border,
                borderWidth: StyleSheet.hairlineWidth,
                borderRadius: ZAYMAX_DESIGN.radius.input,
                borderCurve: "continuous",
                paddingHorizontal: 13,
                paddingVertical: 9,
                fontSize: 20,
                fontWeight: "600",
              }}
            />
          </Animated.View>
          <View
            className="mt-5 flex-row items-center justify-between"
            style={{ gap: 12 }}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text
                className="text-foreground"
                style={ZAYMAX_DESIGN.typography.sectionTitle}
              >
                {t("Übungen", "Exercises")}
              </Text>
              <Text className="mt-1 text-sm text-muted">
                {t(
                  "Mit den Pfeilen sortieren",
                  "Reorder with the arrows",
                  "Zmieniaj kolejność strzałkami",
                )}
              </Text>
            </View>
            <Text
              className="text-sm text-muted"
              style={{ flexShrink: 1, textAlign: "right" }}
            >
              {exercises.length}{" "}
              {exercises.length === 1
                ? t("Übung", "exercise")
                : t("Übungen", "exercises")}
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
            disabled={saving}
            onPress={() => {
              if (savingRef.current) return;
              hapticTap();
              setExercises((current) => [...current, emptyExercise()]);
            }}
            style={({ pressed }) => [
              {
                marginTop: 14,
                borderRadius: ZAYMAX_DESIGN.radius.round,
                borderCurve: "continuous",
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: colors.border,
                paddingVertical: 15,
                paddingHorizontal: 12,
                opacity: pressed ? 0.65 : 1,
              },
            ]}
          >
            <Text
              className="text-center text-foreground"
              style={ZAYMAX_DESIGN.typography.button}
            >
              + {t("Übung hinzufügen", "Add exercise")}
            </Text>
          </MotionPressable>
          <MotionPressable
            accessibilityRole="button"
            disabled={saving}
            onPress={() => void save(false)}
            style={({ pressed }) => [
              {
                marginTop: 20,
                borderRadius: ZAYMAX_DESIGN.radius.round,
                borderCurve: "continuous",
                backgroundColor: ZAYMAX_DESIGN.colors.action,
                paddingVertical: 16,
                paddingHorizontal: 12,
                opacity: saving ? 0.5 : pressed ? 0.8 : 1,
              },
            ]}
          >
            <Text
              className="text-center text-background"
              style={ZAYMAX_DESIGN.typography.button}
            >
              {saving
                ? t("Wird gespeichert …", "Saving …")
                : t("Workout speichern", "Save workout")}
            </Text>
          </MotionPressable>
          <MotionPressable
            accessibilityRole="button"
            disabled={saving}
            onPress={() => void save(true)}
            style={({ pressed }) => [
              {
                marginTop: 10,
                borderRadius: ZAYMAX_DESIGN.radius.round,
                borderCurve: "continuous",
                backgroundColor: ZAYMAX_DESIGN.colors.surfaceRaised,
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: colors.border,
                paddingVertical: 15,
                paddingHorizontal: 12,
                opacity: saving ? 0.5 : pressed ? 0.65 : 1,
              },
            ]}
          >
            <Text
              className="text-center text-foreground"
              style={ZAYMAX_DESIGN.typography.button}
            >
              {t("Als abgeschlossen markieren", "Mark as completed")}
            </Text>
          </MotionPressable>
        </ScrollView>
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
  setCountText: string;
  onSetCountTextChange: (text: string) => void;
  onSetCountCommit: () => void;
  onChange: (patch: ExercisePatch) => void;
  onRemove: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
}) {
  const { t } = useLanguage();
  return (
    <View
      className="mt-3 bg-surface"
      style={{
        width: "100%",
        flexShrink: 0,
        position: "relative",
        overflow: "hidden",
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.border,
        borderRadius: ZAYMAX_DESIGN.radius.card,
        borderCurve: "continuous",
        backgroundColor: "transparent",
        padding: 14,
      }}
    >
      <GlassMaterial intensity={24} />
      <View
        className="flex-row items-center justify-between"
        style={{ minHeight: 44, gap: 6 }}
      >
        <View
          style={{
            minHeight: 36,
            flex: 1,
            flexDirection: "row",
            alignItems: "center",
            paddingHorizontal: 4,
          }}
        >
          <Text
            className="text-muted"
            style={{ ...ZAYMAX_DESIGN.typography.eyebrow, flexShrink: 1 }}
          >
            {t("Übung", "Exercise")} {index + 1}
          </Text>
        </View>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 10,
            paddingHorizontal: 5,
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
                opacity: pressed ? 0.55 : 1,
              })}
            >
              <IconSymbol name="trash.fill" size={18} color={colors.error} />
            </Pressable>
          ) : null}
        </View>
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
          minHeight: 44,
          marginTop: 9,
          borderColor: colors.border,
          borderWidth: StyleSheet.hairlineWidth,
          borderRadius: ZAYMAX_DESIGN.radius.input,
          borderCurve: "continuous",
          paddingHorizontal: 13,
          paddingVertical: 9,
          color: colors.foreground,
          backgroundColor: ZAYMAX_DESIGN.colors.surfaceSoft,
          fontSize: 15,
          fontWeight: "600",
        }}
      />
      <View
        style={{
          width: 104,
          marginTop: 12,
          alignSelf: "flex-start",
          flexShrink: 0,
        }}
      >
        <NumberField
          label={t("Sätze", "Sets")}
          value={setCountText}
          onChange={onSetCountTextChange}
          onCommit={onSetCountCommit}
          colors={colors}
          disabled={disabled}
        />
      </View>
      <Text
        className="mt-4 text-muted"
        style={ZAYMAX_DESIGN.typography.caption}
      >
        {t("Werte pro Satz", "Values per set")}
      </Text>
      <View
        style={{
          width: "100%",
          marginTop: 8,
          gap: 6,
          flexShrink: 0,
        }}
      >
        {resizeRepsPerSet(exercise, exercise.sets).map((reps, setIndex) => (
          <SetDetailRow
            key={setIndex}
            setNumber={setIndex + 1}
            reps={reps}
            weightKg={resizeWeightsPerSet(exercise, exercise.sets)[setIndex]}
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
    </View>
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
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: disabled
          ? colors.border
          : ZAYMAX_DESIGN.colors.borderStrong,
        backgroundColor: disabled
          ? "transparent"
          : ZAYMAX_DESIGN.colors.surfaceSoft,
        opacity: disabled ? 0.28 : pressed ? 0.58 : 1,
      })}
    >
      <IconSymbol
        name={direction === "up" ? "arrow.up" : "arrow.down"}
        size={21}
        color={disabled ? colors.muted : colors.primary}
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
        className="mb-1 text-muted"
        style={ZAYMAX_DESIGN.typography.caption}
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
          minHeight: 42,
          borderColor: colors.border,
          borderWidth: StyleSheet.hairlineWidth,
          borderRadius: ZAYMAX_DESIGN.radius.input,
          borderCurve: "continuous",
          paddingVertical: 8,
          textAlign: "center",
          color: colors.foreground,
          backgroundColor: ZAYMAX_DESIGN.colors.surfaceSoft,
          fontSize: 17,
          fontWeight: "600",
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
  const shownWeight = weightKg
    ? Number((unit === "lbs" ? weightKg * 2.20462 : weightKg).toFixed(2))
    : 0;
  return (
    <View
      testID="editor-set-row"
      style={{
        width: "100%",
        minWidth: 0,
        flexDirection: "row",
        flexWrap: compact ? "wrap" : "nowrap",
        alignItems: "flex-end",
        gap: 7,
        borderColor: colors.border,
        backgroundColor: ZAYMAX_DESIGN.colors.surfaceSoft,
        borderRadius: ZAYMAX_DESIGN.radius.nested,
        borderCurve: "continuous",
        paddingHorizontal: 9,
        paddingVertical: 9,
      }}
    >
      <View
        style={{
          width: compact ? "100%" : 48,
          paddingBottom: compact ? 0 : 8,
          flexDirection: compact ? "row" : "column",
          alignItems: compact ? "center" : undefined,
          gap: compact ? 7 : 0,
        }}
      >
        <Text className="text-[11px] leading-4 font-medium text-muted">
          {t("Satz", "Set")}
        </Text>
        <Text
          style={{
            marginTop: 2,
            color: colors.primary,
            fontSize: 17,
            fontWeight: "600",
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
        <Text className="mb-1 text-xs leading-[17px] font-medium text-muted">
          {t("Wdh.", "Reps")}
        </Text>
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
            minHeight: 43,
            borderColor: colors.border,
            borderWidth: StyleSheet.hairlineWidth,
            borderRadius: ZAYMAX_DESIGN.radius.input,
            borderCurve: "continuous",
            paddingVertical: 8,
            textAlign: "center",
            color: colors.foreground,
            backgroundColor: ZAYMAX_DESIGN.colors.surfaceRaised,
            fontSize: 17,
            fontWeight: "600",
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
        <Text className="mb-1 text-[11px] leading-[17px] font-medium text-muted">
          {unit} · {t("optional", "optional")}
        </Text>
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
        minHeight: 43,
        borderColor: colors.border,
        borderWidth: StyleSheet.hairlineWidth,
        borderRadius: ZAYMAX_DESIGN.radius.input,
        borderCurve: "continuous",
        paddingVertical: 8,
        textAlign: "center",
        color: colors.foreground,
        backgroundColor: ZAYMAX_DESIGN.colors.surfaceRaised,
        fontSize: 17,
        fontWeight: "600",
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
