import { useState } from "react";
import { ScrollView, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { ScreenContainer } from "@/components/screen-container";
import { MotionPressable } from "@/components/motion-pressable";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { CatalogCard } from "@/components/exercise-guide";
import { useColors } from "@/hooks/use-colors";
import { useLanguage } from "@/lib/i18n";
import { exerciseCatalog, local } from "@/lib/training-coach";
import { ZAYMAX_DESIGN as design } from "@/constants/zaymax-design";
export default function ExerciseLibrary() {
  const [query, setQuery] = useState("");
  const router = useRouter();
  const { language, t } = useLanguage();
  const colors = useColors("dark");
  const filtered = exerciseCatalog.filter((item) =>
    [local(item.name, language), local(item.muscles, language)].some((text) =>
      text.toLowerCase().includes(query.trim().toLowerCase()),
    ),
  );
  return (
    <ScreenContainer className="px-5" containerClassName="bg-background">
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          paddingVertical: 14,
        }}
      >
        <MotionPressable
          accessibilityRole="button"
          accessibilityLabel={t("Zurück", "Back", "Wstecz")}
          onPress={() =>
            router.canGoBack() ? router.back() : router.replace("/")
          }
          style={{
            width: 44,
            height: 44,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 24,
            borderCurve: "continuous",
            backgroundColor: design.colors.surface,
          }}
        >
          <IconSymbol name="chevron.left" size={22} color={colors.foreground} />
        </MotionPressable>
        <Text
          style={{
            flex: 1,
            color: colors.foreground,
            fontSize: 25,
            fontWeight: "600",
          }}
        >
          {t("Übungsbibliothek", "Exercise library", "Biblioteka ćwiczeń")}
        </Text>
      </View>
      <TextInput
        accessibilityLabel={t(
          "Übung suchen",
          "Search exercises",
          "Szukaj ćwiczeń",
        )}
        placeholder={t(
          "Übung oder Muskelgruppe suchen",
          "Search exercise or muscle group",
          "Szukaj ćwiczenia lub mięśni",
        )}
        placeholderTextColor={colors.muted}
        value={query}
        onChangeText={setQuery}
        style={{
          minHeight: 48,
          paddingHorizontal: 14,
          color: colors.foreground,
          backgroundColor: design.colors.surface,
          borderRadius: design.radius.input,
          borderCurve: "continuous",
          marginBottom: 12,
        }}
      />
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ gap: 12, paddingBottom: 24 }}
      >
        <Text style={{ fontSize: 14, color: colors.muted, lineHeight: 20 }}>
          {t(
            "Ein Satz ist eine Gruppe von Wiederholungen. Starte mit 5 Minuten lockerem Aufwärmen und leichten Übungssätzen. Wähle eine Belastung, bei der du noch 2–3 Wiederholungen schaffen könntest.",
            "A set is a group of repetitions. Start with five minutes of easy warm-up and light practice sets. Choose a load that leaves 2–3 repetitions in reserve.",
            "Seria to grupa powtórzeń. Zacznij od pięciu minut rozgrzewki i lekkich serii. Dobierz ciężar z zapasem 2–3 powtórzeń.",
          )}
        </Text>
        {filtered.map((item) => (
          <CatalogCard key={item.id} item={item} />
        ))}
        {!filtered.length ? (
          <Text style={{ color: colors.muted }}>
            {t(
              "Keine Übung gefunden",
              "No exercises found",
              "Nie znaleziono ćwiczeń",
            )}
          </Text>
        ) : null}
      </ScrollView>
    </ScreenContainer>
  );
}
