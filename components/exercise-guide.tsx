import { useState } from "react";
import { Keyboard, Modal, ScrollView, Text, View } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { ZAYMAX_DESIGN as design } from "@/constants/zaymax-design";
import { MotionPressable } from "@/components/motion-pressable";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { useColors } from "@/hooks/use-colors";
import { useLanguage } from "@/lib/i18n";
import {
  alternativesFor,
  exerciseCatalog,
  findCatalogExercise,
  local,
  type CatalogExercise,
  type CoachPreferences,
} from "@/lib/training-coach";

/** Original anatomical orientation illustration. Highlights the primary area, not exercise technique. */
export function MuscleIllustration({
  movement,
}: {
  movement: CatalogExercise["movement"];
}) {
  const base = "#42454A";
  const selected = design.colors.accent;
  const legs =
    movement === "legs" || movement === "hinge" || movement === "cardio";
  const upper = movement === "push" || movement === "pull";
  return (
    <Svg
      width={66}
      height={86}
      viewBox="0 0 64 84"
      accessibilityLabel="Muscle group illustration"
    >
      <Circle cx={32} cy={10} r={8} fill={base} />
      <Path
        d="M19 22 Q32 17 45 22 L41 45 Q32 49 23 45 Z"
        fill={upper ? selected : base}
      />
      <Path
        d="M17 25 L8 45 L12 50 L23 32 M47 25 L56 45 L52 50 L41 32"
        fill={upper ? selected : base}
      />
      <Rect
        x={26}
        y={31}
        width={12}
        height={16}
        rx={4}
        fill={movement === "core" ? selected : base}
      />
      <Path
        d="M23 47 L31 47 L30 66 L25 82 L17 82 L21 64 Z M33 47 L41 47 L43 64 L47 82 L39 82 L34 66 Z"
        fill={legs ? selected : base}
      />
    </Svg>
  );
}

export function CatalogCard({
  item,
  onSelect,
}: {
  item: CatalogExercise;
  onSelect?: () => void;
}) {
  const { language, t } = useLanguage();
  const colors = useColors("dark");
  return (
    <View
      style={{
        padding: 14,
        backgroundColor: design.colors.surface,
        borderRadius: design.radius.card,
        borderCurve: "continuous",
        gap: 10,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <MuscleIllustration movement={item.movement} />
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <Text
            style={{
              fontSize: 18,
              fontWeight: "600",
              color: colors.foreground,
            }}
          >
            {local(item.name, language)}
          </Text>
          <Text style={{ fontSize: 13, color: design.colors.accent }}>
            {local(item.muscles, language)}
          </Text>
          <Text style={{ fontSize: 14, color: colors.muted, lineHeight: 20 }}>
            {local(item.cue, language)}
          </Text>
        </View>
      </View>
      {onSelect ? (
        <MotionPressable
          accessibilityRole="button"
          accessibilityLabel={`${t("Übung auswählen", "Choose exercise", "Wybierz ćwiczenie")}: ${local(item.name, language)}`}
          onPress={onSelect}
          style={{
            minHeight: 44,
            backgroundColor: design.colors.surfaceRaised,
            borderRadius: design.radius.round,
            borderCurve: "continuous",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text style={{ color: colors.foreground, fontWeight: "600" }}>
            {t("Übung auswählen", "Choose exercise", "Wybierz ćwiczenie")}
          </Text>
        </MotionPressable>
      ) : null}
    </View>
  );
}

export function ExerciseGuide({
  name,
  kind,
  onSelect,
  coach,
  disabled = false,
  allowLibrary = false,
}: {
  name: string;
  kind?: "strength" | "cardio";
  onSelect?: (item: CatalogExercise) => void;
  coach?: CoachPreferences;
  disabled?: boolean;
  allowLibrary?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  const { language, t } = useLanguage();
  const colors = useColors("dark");
  const match = findCatalogExercise(name);
  const item =
    match && (match.movement === "cardio") === (kind === "cardio")
      ? match
      : undefined;
  if (!item && !allowLibrary) return null;
  const list = item
    ? alternativesFor(item, coach)
    : exerciseCatalog.filter(
        (entry) => (entry.movement === "cardio") === (kind === "cardio"),
      );
  return (
    <>
      <MotionPressable
        accessibilityRole="button"
        accessibilityLabel={
          item
            ? t(
                "Übungshilfe und Alternativen",
                "Exercise guide and alternatives",
                "Instrukcja i alternatywy",
              )
            : t(
                "Übung aus Bibliothek wählen",
                "Choose from exercise library",
                "Wybierz ćwiczenie z biblioteki",
              )
        }
        onPress={() => {
          Keyboard.dismiss();
          setVisible(true);
        }}
        disabled={disabled}
        style={{
          minHeight: 44,
          flexDirection: "row",
          gap: 8,
          alignItems: "center",
          justifyContent: "center",
          opacity: disabled ? 0.45 : 1,
        }}
      >
        <IconSymbol name="book.closed.fill" size={17} color={colors.muted} />
        <Text style={{ color: colors.muted, fontSize: 13 }}>
          {item
            ? t(
                "Übungshilfe & Alternativen",
                "Guide & alternatives",
                "Instrukcja i alternatywy",
              )
            : t(
                "Übung aus Bibliothek wählen",
                "Choose from library",
                "Wybierz z biblioteki",
              )}
        </Text>
      </MotionPressable>
      {visible ? (
        <Modal
          visible
          transparent
          animationType="none"
          onRequestClose={() => setVisible(false)}
          statusBarTranslucent
        >
          <View
            style={{
              flex: 1,
              backgroundColor: "rgba(0,0,0,0.65)",
              justifyContent: "center",
              padding: 18,
            }}
          >
            <View
              accessibilityViewIsModal
              style={{
                maxHeight: "85%",
                width: "100%",
                maxWidth: 520,
                alignSelf: "center",
                borderRadius: design.radius.card,
                borderCurve: "continuous",
                backgroundColor: design.colors.backgroundRaised,
                padding: 16,
                gap: 10,
              }}
            >
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 10 }}
              >
                <Text
                  style={{
                    flex: 1,
                    color: colors.foreground,
                    fontSize: 20,
                    fontWeight: "600",
                  }}
                >
                  {item
                    ? local(item.name, language)
                    : t(
                        "Übungsbibliothek",
                        "Exercise library",
                        "Biblioteka ćwiczeń",
                      )}
                </Text>
                <MotionPressable
                  accessibilityRole="button"
                  accessibilityLabel={t("Schließen", "Close", "Zamknij")}
                  onPress={() => setVisible(false)}
                  style={{
                    width: 44,
                    height: 44,
                    justifyContent: "center",
                    alignItems: "center",
                  }}
                >
                  <IconSymbol name="xmark" size={20} color={colors.muted} />
                </MotionPressable>
              </View>
              <ScrollView
                showsVerticalScrollIndicator={false}
                style={{ flexGrow: 0 }}
                contentContainerStyle={{ gap: 10, paddingBottom: 8 }}
              >
                {item ? (
                  <>
                    <CatalogCard item={item} />
                    <Text
                      style={{
                        color: colors.foreground,
                        fontSize: 16,
                        fontWeight: "600",
                      }}
                    >
                      {t("Alternativen", "Alternatives", "Alternatywy")}
                    </Text>
                  </>
                ) : null}
                {list.map((entry) => (
                  <CatalogCard
                    key={entry.id}
                    item={entry}
                    onSelect={
                      onSelect
                        ? () => {
                            setVisible(false);
                            onSelect(entry);
                          }
                        : undefined
                    }
                  />
                ))}
                {!list.length ? (
                  <Text style={{ color: colors.muted }}>
                    {t(
                      "Keine passende Alternative verfügbar.",
                      "No matching alternative available.",
                      "Brak pasującej alternatywy.",
                    )}
                  </Text>
                ) : null}
              </ScrollView>
            </View>
          </View>
        </Modal>
      ) : null}
    </>
  );
}
