import { useCallback, useMemo, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { Alert } from "@/lib/app-alert";
import { useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GlassMaterial } from "@/components/glass-material";
import { ProfileForm } from "@/components/profile-form";
import { nutritionEstimate } from "@/lib/training-coach";
import { KeyboardDismissButton } from "@/components/keyboard-dismiss-button";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { MotionPressable } from "@/components/motion-pressable";
import { ZAYMAX_DESIGN } from "@/constants/zaymax-design";
import { useColors } from "@/hooks/use-colors";
import { useGlassPreferences } from "@/lib/glass-preferences";
import { hapticSuccess, hapticTap, hapticWarning } from "@/lib/haptics";
import { useLanguage } from "@/lib/i18n";
import {
  bmiLevel,
  bmiMarkerPosition,
  calculateAge,
  calculateBmi,
  formatBirthDate,
  loadProfile,
  saveProfile,
  type BmiLevel,
  type UserProfile,
} from "@/lib/profile";
import {
  getProfileGeneration,
  isProfileGenerationCurrent,
} from "@/lib/profile-tasks";

const BMI_COLORS: Record<BmiLevel, string> = {
  low: "#5FA8FF",
  healthy: "#E8C46C",
  elevated: "#F28A4B",
  high: "#F06D75",
};

function NutritionCard({ profile }: { profile: UserProfile }) {
  const { t, locale } = useLanguage();
  const colors = useColors("dark");
  const estimate = nutritionEstimate(
    profile.coach,
    profile.weightKg,
    profile.heightCm,
    calculateAge(profile.birthDate),
  );
  if (!profile.coach?.nutrition) return null;
  return (
    <View
      style={{
        marginTop: 16,
        padding: 18,
        gap: 12,
        backgroundColor: ZAYMAX_DESIGN.colors.surface,
        borderRadius: ZAYMAX_DESIGN.radius.card,
        borderCurve: "continuous",
      }}
    >
      <Text
        style={{ color: colors.foreground, fontSize: 21, fontWeight: "600" }}
      >
        {t("Ernährung · täglich", "Daily nutrition", "Odżywianie · dziennie")}
      </Text>
      {estimate ? (
        <>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            {[
              {
                label: t("Kalorien", "Calories", "Kalorie"),
                value: `${estimate.caloriesLow.toLocaleString(locale)}–${estimate.caloriesHigh.toLocaleString(locale)} kcal`,
              },
              {
                label: t("Eiweiß", "Protein", "Białko"),
                value: `${estimate.proteinLow}–${estimate.proteinHigh} g`,
              },
            ].map((metric) => (
              <View
                key={metric.label}
                style={{
                  flex: 1,
                  minWidth: 120,
                  backgroundColor: ZAYMAX_DESIGN.colors.surfaceSoft,
                  borderRadius: ZAYMAX_DESIGN.radius.input,
                  borderCurve: "continuous",
                  padding: 12,
                  gap: 5,
                }}
              >
                <Text style={{ color: colors.muted, fontSize: 13 }}>
                  {metric.label}
                </Text>
                <Text
                  style={{
                    color: ZAYMAX_DESIGN.colors.accent,
                    fontSize: 20,
                    fontWeight: "600",
                  }}
                >
                  {metric.value}
                </Text>
              </View>
            ))}
          </View>
          <Text style={{ color: colors.muted, fontSize: 14 }}>
            {t(
              "Geschätzter Ruhebedarf",
              "Estimated resting energy",
              "Szacunkowy metabolizm spoczynkowy",
            )}{" "}
            · {estimate.resting} kcal
          </Text>
          <Text style={{ color: colors.muted, fontSize: 14 }}>
            {t(
              "Geschätzter Erhaltungsbedarf",
              "Estimated maintenance",
              "Szacunkowe utrzymanie wagi",
            )}{" "}
            · {estimate.maintenance} kcal
          </Text>
          <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 19 }}>
            {t(
              "Orientierungsbereiche, keine Pflichtziele. Schätzung nach Mifflin–St Jeor und ISSN. Bedarf kann individuell abweichen.",
              "Approximate ranges, not mandatory targets. Estimated using Mifflin–St Jeor and ISSN. Individual needs vary.",
              "Zakresy orientacyjne. Szacunki wg Mifflin–St Jeor i ISSN. Rzeczywiste potrzeby mogą się różnić.",
            )}
          </Text>
        </>
      ) : (
        <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 20 }}>
          {t(
            "Mit den aktuellen Angaben ist keine geeignete Schätzung verfügbar. Über den Trainingsassistenten kannst du deine Angaben ändern oder die Richtwerte deaktivieren.",
            "No suitable estimate is available for your current information. Update your details or disable estimates in Training Coach.",
            "Brak odpowiedniego szacunku dla tych danych. Zmień dane lub wyłącz szacunki w asystencie.",
          )}
        </Text>
      )}
    </View>
  );
}

export function ProfileBmiCard() {
  const colors = useColors("dark");
  const { reduceMotion } = useGlassPreferences();
  const { locale, t } = useLanguage();
  const { fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [profile, setProfile] = useState<UserProfile>({
    onboardingCompleted: true,
  });
  const [editVisible, setEditVisibleState] = useState(false);
  const editVisibleRef = useRef(false);
  const setEditVisible = useCallback((visible: boolean) => {
    editVisibleRef.current = visible;
    setEditVisibleState(visible);
  }, []);
  const profileSaveRef = useRef(false);
  const refreshGeneration = useRef(0);
  const draftGeneration = useRef(getProfileGeneration());
  const renderedDataGeneration = useRef(getProfileGeneration());

  const refresh = useCallback(() => {
    const generation = ++refreshGeneration.current;
    const dataGeneration = getProfileGeneration();
    if (renderedDataGeneration.current !== dataGeneration) {
      renderedDataGeneration.current = dataGeneration;
      setProfile({ onboardingCompleted: true });
      setEditVisible(false);
    }
    void loadProfile()
      .then((next) => {
        if (
          generation === refreshGeneration.current &&
          isProfileGenerationCurrent(dataGeneration) &&
          !editVisibleRef.current &&
          !profileSaveRef.current
        )
          setProfile(next);
      })
      .catch(() => {
        // Keep the previously loaded profile when local storage is unavailable.
      });
    return () => {
      // A response from an old focus (including Strict Mode replay) is obsolete.
      refreshGeneration.current += 1;
    };
  }, [setEditVisible]);
  useFocusEffect(refresh);

  function openEditor() {
    hapticTap();
    // ProfileForm synchronizes its inputs when initialProfile changes. A late
    // focus read must not replace that prop while the user is editing a draft.
    refreshGeneration.current += 1;
    draftGeneration.current = getProfileGeneration();
    setEditVisible(true);
  }

  function closeEditor() {
    if (profileSaveRef.current) return;
    setEditVisible(false);
    refresh();
  }

  const bmi = useMemo(() => calculateBmi(profile), [profile]);
  const adultBmi = (calculateAge(profile.birthDate) ?? 0) >= 20;
  const level = bmi === undefined ? undefined : bmiLevel(bmi);
  const isComplete = Boolean(
    profile.weightKg && profile.heightCm && profile.birthDate,
  );

  async function updateProfile(
    values: Pick<UserProfile, "weightKg" | "heightCm" | "birthDate">,
  ) {
    if (profileSaveRef.current) return;
    profileSaveRef.current = true;
    refreshGeneration.current += 1;
    try {
      const saveGeneration = draftGeneration.current;
      const next = await saveProfile(
        {
          ...profile,
          ...values,
          onboardingCompleted: true,
        },
        saveGeneration,
      );
      if (!next) {
        const dataGeneration = getProfileGeneration();
        const replacement = await loadProfile();
        if (!isProfileGenerationCurrent(dataGeneration)) return;
        setProfile(replacement);
        setEditVisible(false);
        return;
      }
      if (!isProfileGenerationCurrent(saveGeneration)) {
        const replacementGeneration = getProfileGeneration();
        const replacement = await loadProfile();
        if (!isProfileGenerationCurrent(replacementGeneration)) return;
        setProfile(replacement);
        setEditVisible(false);
        return;
      }
      // Also invalidate reads that began when focus returned during this save.
      refreshGeneration.current += 1;
      setProfile(next);
      setEditVisible(false);
      hapticSuccess();
    } catch {
      hapticWarning();
      Alert.alert(
        t(
          "Körperdaten nicht gespeichert",
          "Body data not saved",
          "Nie zapisano danych ciała",
        ),
        t(
          "Deine bisherigen Daten bleiben erhalten. Bitte versuche es erneut.",
          "Your previous data remains unchanged. Please try again.",
          "Poprzednie dane pozostają bez zmian. Spróbuj ponownie.",
        ),
      );
    } finally {
      profileSaveRef.current = false;
    }
  }

  return (
    <>
      <View
        style={{
          marginBottom: 16,
          position: "relative",
          overflow: "hidden",
          borderRadius: ZAYMAX_DESIGN.radius.card,
          borderCurve: "continuous",
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: "transparent",
          padding: 18,
          ...ZAYMAX_DESIGN.shadow,
        }}
      >
        <GlassMaterial intensity={27} />
        <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
          <View style={{ flex: 1, paddingRight: 12 }}>
            <Text
              style={{
                color: colors.muted,
                ...ZAYMAX_DESIGN.typography.eyebrow,
              }}
            >
              {t("Körper und BMI", "Body and BMI")}
            </Text>
            <Text
              style={{
                marginTop: 7,
                color: colors.foreground,
                ...ZAYMAX_DESIGN.typography.sectionTitle,
              }}
            >
              {t("Deine Übersicht", "Your overview")}
            </Text>
          </View>
          <MotionPressable
            accessibilityRole="button"
            accessibilityLabel={t("Körperdaten bearbeiten", "Edit body data")}
            onPress={openEditor}
            style={({ pressed }) => ({
              width: 44,
              height: 44,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: ZAYMAX_DESIGN.radius.round,
              borderCurve: "continuous",
              borderWidth: 1,
              borderColor: ZAYMAX_DESIGN.colors.borderStrong,
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <IconSymbol name="pencil" size={18} color={colors.primary} />
          </MotionPressable>
        </View>

        {isComplete && bmi !== undefined && level ? (
          <>
            <View
              testID="profile-metrics"
              style={{
                marginTop: 17,
                flexDirection: "row",
                flexWrap: "wrap",
                gap: 8,
              }}
            >
              <ProfileMetric
                fontScale={fontScale}
                label={t("Gewicht", "Weight")}
                value={`${formatProfileNumber(profile.weightKg!, locale)} kg`}
                colors={colors}
              />
              <ProfileMetric
                fontScale={fontScale}
                label={t("Größe", "Height")}
                value={`${formatProfileNumber(profile.heightCm!, locale)} cm`}
                colors={colors}
              />
              <ProfileMetric
                fontScale={fontScale}
                label={t("Alter", "Age")}
                value={`${calculateAge(profile.birthDate) ?? "—"}`}
                colors={colors}
              />
            </View>

            {adultBmi ? (
              <View
                style={{
                  marginTop: 16,
                  borderRadius: ZAYMAX_DESIGN.radius.nested,
                  borderCurve: "continuous",
                  backgroundColor: colors.background,
                  padding: 16,
                }}
              >
                <View
                  style={{
                    flexDirection: "row",
                    flexWrap: "wrap",
                    gap: 12,
                    alignItems: "center",
                    justifyContent: "space-between",
                  }}
                >
                  <View>
                    <Text
                      style={{
                        color: colors.muted,
                        ...ZAYMAX_DESIGN.typography.eyebrow,
                      }}
                    >
                      BMI
                    </Text>
                    <Text
                      style={{
                        marginTop: 3,
                        color: colors.foreground,
                        fontSize: 32,
                        fontWeight: "700",
                        fontVariant: ["tabular-nums"],
                      }}
                    >
                      {formatProfileNumber(bmi, locale)}
                    </Text>
                  </View>
                  <View
                    style={{
                      alignItems: "flex-end",
                      flexShrink: 1,
                      minWidth: 0,
                      maxWidth: "100%",
                    }}
                  >
                    <View
                      style={{
                        width: 34,
                        height: 34,
                        alignItems: "center",
                        justifyContent: "center",
                        borderRadius: ZAYMAX_DESIGN.radius.round,
                        borderCurve: "continuous",
                        borderWidth: 1,
                        borderColor: BMI_COLORS[level],
                        backgroundColor: `${BMI_COLORS[level]}18`,
                      }}
                    >
                      <Text
                        style={{
                          color: BMI_COLORS[level],
                          fontSize: 17,
                          fontWeight: "700",
                        }}
                      >
                        {bmiIndicator(level)}
                      </Text>
                    </View>
                    <Text
                      style={{
                        marginTop: 2,
                        color: BMI_COLORS[level],
                        fontSize: 13,
                        lineHeight: 19,
                        fontWeight: "600",
                        textAlign: "right",
                      }}
                    >
                      {bmiLabel(level, t)}
                    </Text>
                  </View>
                </View>
                <BmiScale bmi={bmi} colors={colors} />
              </View>
            ) : (
              <Text
                style={{ color: colors.muted, fontSize: 14, marginTop: 16 }}
              >
                {t(
                  "Die BMI-Einstufung für Erwachsene wird ab 20 Jahren angezeigt.",
                  "Adult BMI categories are shown from age 20.",
                  "Kategorie BMI dla dorosłych są wyświetlane od 20. roku życia.",
                )}
              </Text>
            )}

            <Text
              style={{
                marginTop: 13,
                color: colors.muted,
                ...ZAYMAX_DESIGN.typography.caption,
              }}
            >
              {t(
                `Geburtstag: ${formatBirthDate(profile.birthDate, locale)} · Der BMI ist ein grober Richtwert, keine medizinische Beratung oder Diagnose.`,
                `Birthday: ${formatBirthDate(profile.birthDate, locale)} · BMI is a general guide, not medical advice or a diagnosis.`,
                `Data urodzenia: ${formatBirthDate(profile.birthDate, locale)} · BMI jest wartością orientacyjną, a nie poradą medyczną ani diagnozą.`,
              )}
            </Text>
          </>
        ) : (
          <View style={{ marginTop: 15 }}>
            <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 21 }}>
              {t(
                "Trage Gewicht, Größe und Geburtstag ein. Daraus erstellt Zaymax deine persönliche Übersicht.",
                "Add weight, height and birthday. Zaymax will turn them into your personal overview.",
              )}
            </Text>
            <MotionPressable
              accessibilityRole="button"
              onPress={openEditor}
              style={({ pressed }) => ({
                minHeight: 46,
                paddingHorizontal: 12,
                paddingVertical: 12,
                marginTop: 15,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: ZAYMAX_DESIGN.radius.round,
                borderCurve: "continuous",
                backgroundColor: ZAYMAX_DESIGN.colors.action,
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <Text
                style={{
                  color: colors.background,
                  ...ZAYMAX_DESIGN.typography.button,
                }}
              >
                {t("Daten eintragen", "Add data")}
              </Text>
            </MotionPressable>
          </View>
        )}
      </View>

      {profile.coach ? <NutritionCard profile={profile} /> : null}
      {profile.weightHistory?.length ? (
        <View
          style={{
            marginTop: 16,
            padding: 18,
            gap: 12,
            backgroundColor: ZAYMAX_DESIGN.colors.surface,
            borderRadius: ZAYMAX_DESIGN.radius.card,
            borderCurve: "continuous",
          }}
        >
          <Text
            style={{
              color: colors.foreground,
              fontSize: 21,
              fontWeight: "600",
            }}
          >
            {t("Gewichtsverlauf", "Weight history", "Historia wagi")}
          </Text>
          {profile.weightHistory
            .slice(-5)
            .reverse()
            .map((entry) => (
              <View
                key={entry.date}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                }}
              >
                <Text style={{ color: colors.muted }}>
                  {formatBirthDate(entry.date, locale)}
                </Text>
                <Text style={{ color: colors.foreground, fontWeight: "600" }}>
                  {formatProfileNumber(entry.weightKg, locale)} kg
                </Text>
              </View>
            ))}
        </View>
      ) : null}
      <Modal
        visible={editVisible}
        transparent
        animationType={reduceMotion || Platform.OS === "web" ? "none" : "fade"}
        onRequestClose={closeEditor}
      >
        <View
          style={{ flex: 1, backgroundColor: ZAYMAX_DESIGN.colors.overlay }}
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "padding" : undefined}
            style={{
              flex: 1,
              backgroundColor: ZAYMAX_DESIGN.colors.overlay,
            }}
          >
            <ScrollView
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode={
                Platform.OS === "ios" ? "interactive" : "on-drag"
              }
              automaticallyAdjustKeyboardInsets={false}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{
                flexGrow: 1,
                justifyContent: "center",
                paddingHorizontal: 20,
                paddingTop: insets.top + 20,
                paddingBottom: insets.bottom + 20,
              }}
            >
              <View
                style={{
                  position: "relative",
                  overflow: "hidden",
                  borderRadius: ZAYMAX_DESIGN.radius.hero,
                  borderCurve: "continuous",
                  borderWidth: 1,
                  borderColor: colors.border,
                  backgroundColor: "transparent",
                  padding: 21,
                  ...ZAYMAX_DESIGN.shadow,
                }}
              >
                <GlassMaterial
                  raised
                  intensity={32}
                  radius={ZAYMAX_DESIGN.radius.hero}
                />
                <Text
                  style={{
                    color: colors.muted,
                    ...ZAYMAX_DESIGN.typography.eyebrow,
                  }}
                >
                  {t("Dein Profil", "Your profile")}
                </Text>
                <Text
                  style={{
                    marginTop: 7,
                    color: colors.foreground,
                    ...ZAYMAX_DESIGN.typography.pageTitle,
                  }}
                >
                  {t("Körperdaten", "Body data")}
                </Text>
                <ProfileForm
                  initialProfile={profile}
                  submitLabel={t("Daten speichern", "Save data")}
                  onSubmit={updateProfile}
                  onCancel={closeEditor}
                />
              </View>
            </ScrollView>
          </KeyboardAvoidingView>
          <KeyboardDismissButton />
        </View>
      </Modal>
    </>
  );
}

function ProfileMetric({
  fontScale,
  label,
  value,
  colors,
}: {
  fontScale: number;
  label: string;
  value: string;
  colors: any;
}) {
  return (
    <View
      testID="profile-metric"
      style={{
        flexGrow: 1,
        flexBasis: 96 * fontScale,
        minWidth: 0,
        maxWidth: "100%",
        minHeight: 62,
        justifyContent: "center",
        borderRadius: ZAYMAX_DESIGN.radius.input,
        borderCurve: "continuous",
        backgroundColor: ZAYMAX_DESIGN.colors.surfaceSoft,
        paddingHorizontal: 10,
        paddingVertical: 10,
      }}
    >
      <Text
        style={{
          color: colors.muted,
          fontSize: 12,
          lineHeight: 17,
          fontWeight: "500",
        }}
      >
        {label}
      </Text>
      <Text
        style={{
          marginTop: 5,
          color: colors.foreground,
          fontSize: 14,
          fontWeight: "600",
          fontVariant: ["tabular-nums"],
        }}
      >
        {value}
      </Text>
    </View>
  );
}

function BmiScale({ bmi, colors }: { bmi: number; colors: any }) {
  const { t } = useLanguage();
  const marker = bmiMarkerPosition(bmi);
  return (
    <View style={{ marginTop: 15 }}>
      <View style={{ height: 20, justifyContent: "flex-end" }}>
        <View
          style={{
            height: 11,
            flexDirection: "row",
            overflow: "hidden",
            borderRadius: ZAYMAX_DESIGN.radius.round,
            borderCurve: "continuous",
          }}
        >
          <View style={{ flex: 4.5, backgroundColor: BMI_COLORS.low }} />
          <View style={{ flex: 6.5, backgroundColor: BMI_COLORS.healthy }} />
          <View style={{ flex: 5, backgroundColor: BMI_COLORS.elevated }} />
          <View style={{ flex: 10, backgroundColor: BMI_COLORS.high }} />
        </View>
        <View
          style={{
            position: "absolute",
            left: `${marker}%`,
            top: 0,
            marginLeft: -6,
            width: 0,
            height: 0,
            borderLeftWidth: 6,
            borderRightWidth: 6,
            borderTopWidth: 8,
            borderLeftColor: "transparent",
            borderRightColor: "transparent",
            borderTopColor: colors.foreground,
          }}
        />
      </View>
      <View
        testID="profile-bmi-scale-labels"
        style={{
          marginTop: 5,
          flexDirection: "row",
          alignItems: "flex-start",
          gap: 4,
        }}
      >
        <Text
          style={{ flex: 1, minWidth: 0, color: colors.muted, fontSize: 9 }}
        >
          {t("Niedrig", "Low")}
        </Text>
        <Text
          style={{
            flex: 1,
            minWidth: 0,
            textAlign: "center",
            color: colors.muted,
            fontSize: 9,
          }}
        >
          {t("Gut", "Good")}
        </Text>
        <Text
          style={{
            flex: 1,
            minWidth: 0,
            textAlign: "center",
            color: colors.muted,
            fontSize: 9,
          }}
        >
          {t("Mittel", "Medium")}
        </Text>
        <Text
          style={{
            flex: 1,
            minWidth: 0,
            textAlign: "right",
            color: colors.muted,
            fontSize: 9,
          }}
        >
          {t("Hoch", "High")}
        </Text>
      </View>
    </View>
  );
}

function bmiIndicator(level: BmiLevel) {
  if (level === "healthy") return "✓";
  if (level === "elevated") return "–";
  return "!";
}

function formatProfileNumber(value: number, locale: string) {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(
    value,
  );
}

function bmiLabel(
  level: BmiLevel,
  t: (de: string, en: string, pl?: string) => string,
) {
  const labels: Record<BmiLevel, [string, string, string]> = {
    low: ["Niedriger Bereich", "Low range", "Niski zakres"],
    healthy: ["Guter Bereich", "Healthy range", "Dobry zakres"],
    elevated: ["Mittlerer Bereich", "Medium range", "Średni zakres"],
    high: ["Hoher Bereich", "High range", "Wysoki zakres"],
  };
  return t(...labels[level]);
}
