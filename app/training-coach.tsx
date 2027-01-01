import { useEffect, useRef, useState } from "react";
import {
  Keyboard,
  Platform,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import Animated from "react-native-reanimated";
import { ScreenContainer } from "@/components/screen-container";
import { MotionPressable } from "@/components/motion-pressable";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { softFadeIn } from "@/components/motion-presets";
import { ZAYMAX_DESIGN as design } from "@/constants/zaymax-design";
import { useLanguage } from "@/lib/i18n";
import { useGlassPreferences } from "@/lib/glass-preferences";
import { useColors } from "@/hooks/use-colors";
import { hapticSelection, hapticSuccess } from "@/lib/haptics";
import {
  defaultCoach,
  generateTrainingPlan,
  local,
  nutritionEstimate,
  recommendedDays,
  type CoachPreferences,
} from "@/lib/training-coach";
import {
  calculateAge,
  formatBirthDateInput,
  loadProfile,
  parseBirthDateInput,
  parseDecimalInput,
  type UserProfile,
} from "@/lib/profile";
import { getProfileGeneration } from "@/lib/profile-tasks";
import { getWorkoutDataGeneration, uid, type Workout } from "@/lib/workouts";
import { loadTrainingDays, type Weekday } from "@/lib/reminders";
import { saveCoachPlan } from "@/lib/coach-storage";
import { Alert } from "@/lib/app-alert";

type Labels = readonly [string, string, string];
type Choice = { value: string | number; label: Labels };
const choices = (values: [string | number, Labels][]): Choice[] =>
  values.map(([value, label]) => ({ value, label }));
const questions: {
  key: keyof Omit<CoachPreferences, "nutrition">;
  title: Labels;
  options: Choice[];
}[] = [
  {
    key: "goal",
    title: ["Was ist dein Ziel?", "What is your goal?", "Jaki jest Twój cel?"],
    options: choices([
      ["muscle", ["Muskelaufbau", "Build muscle", "Budowa mięśni"]],
      ["fatLoss", ["Fettabbau", "Lose fat", "Redukcja tkanki tłuszczowej"]],
      ["endurance", ["Kondition", "Improve endurance", "Kondycja"]],
      [
        "recomp",
        [
          "Body Recomposition · Muskeln aufbauen und Fett abbauen",
          "Body recomposition · Build muscle and lose fat",
          "Rekompozycja · Budowa mięśni i redukcja tłuszczu",
        ],
      ],
    ]),
  },
  {
    key: "level",
    title: [
      "Wie viel Erfahrung hast du?",
      "How experienced are you?",
      "Jakie masz doświadczenie?",
    ],
    options: choices([
      ["beginner", ["Anfänger", "Beginner", "Początkujący"]],
      [
        "intermediate",
        ["Fortgeschritten", "Intermediate", "Średniozaawansowany"],
      ],
      ["advanced", ["Erfahren", "Experienced", "Zaawansowany"]],
    ]),
  },
  {
    key: "location",
    title: ["Wo trainierst du?", "Where do you train?", "Gdzie trenujesz?"],
    options: choices([
      ["home", ["Zuhause", "At home", "W domu"]],
      ["gym", ["Fitnessstudio", "Gym", "Siłownia"]],
      ["outdoors", ["Draußen", "Outdoors", "Na zewnątrz"]],
    ]),
  },
  {
    key: "style",
    title: [
      "Wie möchtest du trainieren?",
      "How do you want to train?",
      "Jak chcesz trenować?",
    ],
    options: choices([
      [
        "weights",
        ["Gewichte & Geräte", "Weights and machines", "Ciężary i maszyny"],
      ],
      [
        "bodyweight",
        [
          "Calisthenics · Körpergewicht",
          "Calisthenics · Bodyweight",
          "Kalistenika · Masa ciała",
        ],
      ],
      ["mixed", ["Gemischt", "Mixed", "Mieszany"]],
    ]),
  },
  {
    key: "equipment",
    title: [
      "Welche Ausstattung hast du?",
      "What equipment do you have?",
      "Jaki masz sprzęt?",
    ],
    options: choices([
      ["none", ["Kein Equipment", "No equipment", "Bez sprzętu"]],
      ["dumbbells", ["Kurzhanteln", "Dumbbells", "Hantle"]],
      [
        "gym",
        [
          "Fitnessgeräte & Hanteln",
          "Gym machines and dumbbells",
          "Maszyny i hantle",
        ],
      ],
      ["bar", ["Klimmzugstange", "Pull-up bar", "Drążek"]],
    ]),
  },
  {
    key: "days",
    title: [
      "Wie oft pro Woche?",
      "How often per week?",
      "Ile razy w tygodniu?",
    ],
    options: choices(
      [2, 3, 4, 5, 6].map((n) => [n, [`${n} Tage`, `${n} days`, `${n} dni`]]),
    ),
  },
  {
    key: "minutes",
    title: [
      "Wie lange pro Training?",
      "How long per workout?",
      "Ile czasu na trening?",
    ],
    options: choices(
      [20, 30, 45, 60, 90].map((n) => [
        n,
        [`${n} min`, `${n} min`, `${n} min`],
      ]),
    ),
  },
  {
    key: "activity",
    title: [
      "Wie aktiv ist dein Alltag?",
      "How active is your daily life?",
      "Jak aktywny jest Twój dzień?",
    ],
    options: choices([
      ["low", ["Überwiegend sitzend", "Mostly sitting", "Głównie siedzący"]],
      [
        "medium",
        ["Regelmäßig in Bewegung", "Regularly active", "Regularnie aktywny"],
      ],
      [
        "high",
        ["Viel körperliche Bewegung", "Very physically active", "Dużo ruchu"],
      ],
    ]),
  },
  {
    key: "sex",
    title: [
      "Welche Berechnungsgrundlage passt zu dir?",
      "Which estimate should we use?",
      "Która podstawa obliczeń pasuje do Ciebie?",
    ],
    options: choices([
      ["female", ["Weiblich", "Female", "Kobieta"]],
      ["male", ["Männlich", "Male", "Mężczyzna"]],
      ["unspecified", ["Keine Angabe", "Prefer not to say", "Bez odpowiedzi"]],
    ]),
  },
];
const dayLabels: Record<Weekday, Labels> = {
  monday: ["Mo", "Mon", "Pon"],
  tuesday: ["Di", "Tue", "Wt"],
  wednesday: ["Mi", "Wed", "Śr"],
  thursday: ["Do", "Thu", "Czw"],
  friday: ["Fr", "Fri", "Pt"],
  saturday: ["Sa", "Sat", "Sob"],
  sunday: ["So", "Sun", "Nd"],
};

export default function TrainingCoachScreen() {
  const { language, t } = useLanguage();
  const colors = useColors("dark");
  const { reduceMotion } = useGlassPreferences();
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [coach, setCoach] = useState(defaultCoach);
  const [profile, setProfile] = useState<UserProfile>({
    onboardingCompleted: false,
  });
  const [weight, setWeight] = useState("");
  const [height, setHeight] = useState("");
  const [birthday, setBirthday] = useState("");
  const [plans, setPlans] = useState<Workout[]>([]);
  const [days, setDays] = useState<Weekday[]>([]);
  const [applyDays, setApplyDays] = useState(true);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const saving = useRef(false);
  const alive = useRef(true);
  const generation = useRef(getWorkoutDataGeneration());
  const profileGeneration = useRef(getProfileGeneration());
  const scroll = useRef<ScrollView>(null);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    let active = true;
    void Promise.all([loadProfile(), loadTrainingDays()])
      .then(([loaded, existingDays]) => {
        if (!active) return;
        setProfile(loaded);
        setCoach(loaded.coach ?? defaultCoach);
        setWeight(loaded.weightKg ? String(loaded.weightKg) : "");
        setHeight(loaded.heightCm ? String(loaded.heightCm) : "");
        setBirthday(formatBirthDateInput(loaded.birthDate));
        setApplyDays(existingDays.length === 0);
        setReady(true);
      })
      .catch(() => {
        if (active)
          setError(
            t(
              "Daten konnten nicht geladen werden.",
              "Could not load data.",
              "Nie udało się wczytać danych.",
            ),
          );
      });
    return () => {
      active = false;
    };
  }, [t]);
  const question = questions[step];
  const bodyStep = step === questions.length;
  const review = step === questions.length + 1;
  const total = questions.length + 2;
  const body = {
    ...profile,
    weightKg: weight.trim() ? parseDecimalInput(weight) : undefined,
    heightCm: height.trim() ? parseDecimalInput(height) : undefined,
    birthDate: birthday.trim() ? parseBirthDateInput(birthday) : undefined,
    coach,
  };
  const nutrition = nutritionEstimate(
    coach,
    body.weightKg,
    body.heightCm,
    calculateAge(body.birthDate),
  );
  function move(next: number) {
    Keyboard.dismiss();
    setError("");
    setStep(next);
    scroll.current?.scrollTo({ y: 0, animated: false });
    hapticSelection();
  }
  function next() {
    if (bodyStep) {
      if (
        (weight.trim() &&
          (!body.weightKg || body.weightKg < 20 || body.weightKg > 500)) ||
        (height.trim() &&
          (!body.heightCm || body.heightCm < 80 || body.heightCm > 250)) ||
        (birthday.trim() && !body.birthDate)
      ) {
        setError(
          t(
            "Bitte prüfe deine Angaben oder lasse das Feld leer.",
            "Check your entries or leave the field blank.",
            "Sprawdź dane lub pozostaw pole puste.",
          ),
        );
        return;
      }
      setPlans(generateTrainingPlan(coach, language, uid));
      setDays(recommendedDays(coach.days));
    }
    move(step + 1);
  }
  async function save(profileOnly = false) {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    try {
      await saveCoachPlan(
        body,
        profileOnly ? [] : plans,
        !profileOnly && applyDays ? days : undefined,
        generation.current,
        profileGeneration.current,
      );
      if (alive.current) {
        hapticSuccess();
        router.replace("/");
      }
    } catch {
      if (alive.current)
        Alert.alert(
          t(
            "Speichern fehlgeschlagen",
            "Could not save",
            "Nie udało się zapisać",
          ),
          t(
            "Bitte versuche es erneut oder öffne den Assistenten neu.",
            "Try again or reopen the coach.",
            "Spróbuj ponownie lub otwórz asystenta od nowa.",
          ),
        );
    } finally {
      saving.current = false;
      if (alive.current) setBusy(false);
    }
  }
  const choiceStyle = (selected: boolean) => ({
    minHeight: 55,
    borderRadius: design.radius.card,
    borderCurve: "continuous" as const,
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
    flexDirection: "row" as const,
    alignItems: "center" as const,
    backgroundColor: selected
      ? design.colors.accentSoft
      : design.colors.surface,
    borderWidth: 1,
    borderColor: selected ? design.colors.accent : design.colors.border,
  });
  return (
    <ScreenContainer className="px-5" containerClassName="bg-background">
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          paddingVertical: 12,
        }}
      >
        <MotionPressable
          accessibilityRole="button"
          accessibilityLabel={t("Zurück", "Back", "Wstecz")}
          disabled={busy}
          onPress={() =>
            step > 0
              ? move(step - 1)
              : router.canGoBack()
                ? router.back()
                : router.replace("/")
          }
          style={{
            width: 44,
            height: 44,
            borderRadius: 24,
            borderCurve: "continuous",
            backgroundColor: design.colors.surface,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <IconSymbol name="chevron.left" size={22} color={colors.foreground} />
        </MotionPressable>
        <Text
          style={{
            flex: 1,
            color: colors.foreground,
            fontSize: 21,
            fontWeight: "600",
          }}
        >
          {t("Trainingsassistent", "Training coach", "Asystent treningowy")}
        </Text>
        <MotionPressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() =>
            router.canGoBack() ? router.back() : router.replace("/")
          }
          style={{ minHeight: 44, justifyContent: "center" }}
        >
          <Text style={{ color: colors.muted }}>
            {t("Schließen", "Close", "Zamknij")}
          </Text>
        </MotionPressable>
      </View>
      <View
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: total, now: step + 1 }}
        style={{
          height: 4,
          backgroundColor: design.colors.surfaceRaised,
          borderRadius: 2,
          overflow: "hidden",
          marginBottom: 12,
        }}
      >
        <View
          style={{
            height: 4,
            width: `${((step + 1) / total) * 100}%`,
            backgroundColor: design.colors.accent,
          }}
        />
      </View>
      <ScrollView
        automaticallyAdjustKeyboardInsets={Platform.OS === "ios"}
        keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
        showsVerticalScrollIndicator={false}
        ref={scroll}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingTop: 16, paddingBottom: 24, gap: 16 }}
      >
        {!ready ? (
          <Text style={{ color: colors.muted }}>
            {error || t("Wird geladen …", "Loading …", "Ładowanie …")}
          </Text>
        ) : (
          <Animated.View
            key={step}
            entering={softFadeIn(reduceMotion)}
            style={{ gap: 14 }}
          >
            <Text style={{ color: colors.muted, fontSize: 13 }}>
              {step + 1} / {total}
            </Text>
            {question ? (
              <>
                <Text
                  accessibilityRole="header"
                  style={{
                    color: colors.foreground,
                    fontSize: 30,
                    fontWeight: "600",
                  }}
                >
                  {local(question.title, language)}
                </Text>
                {question.key === "sex" ? (
                  <Text style={{ color: colors.muted, fontSize: 14 }}>
                    {t(
                      "Nur für die optionale Schätzung des Energiebedarfs.",
                      "Only for the optional energy estimate.",
                      "Tylko do opcjonalnego oszacowania zapotrzebowania.",
                    )}
                  </Text>
                ) : null}
                {question.options
                  .filter(
                    (option) =>
                      question.key !== "equipment" ||
                      coach.location !== "outdoors" ||
                      option.value !== "gym",
                  )
                  .map((option) => (
                    <MotionPressable
                      key={option.value}
                      accessibilityRole="radio"
                      accessibilityLabel={local(option.label, language)}
                      accessibilityState={{
                        checked: coach[question.key] === option.value,
                      }}
                      onPress={() => {
                        hapticSelection();
                        setCoach((current) => ({
                          ...current,
                          [question.key]: option.value,
                          ...(question.key === "location"
                            ? {
                                equipment:
                                  option.value === "gym" ? "gym" : "none",
                              }
                            : {}),
                        }));
                      }}
                      style={choiceStyle(coach[question.key] === option.value)}
                    >
                      <Text
                        style={{
                          color: colors.foreground,
                          flex: 1,
                          fontSize: 17,
                          fontWeight: "500",
                        }}
                      >
                        {local(option.label, language)}
                      </Text>
                      <IconSymbol
                        name={
                          coach[question.key] === option.value
                            ? "checkmark.circle.fill"
                            : "circle"
                        }
                        color={
                          coach[question.key] === option.value
                            ? design.colors.accent
                            : colors.muted
                        }
                        size={22}
                      />
                    </MotionPressable>
                  ))}
              </>
            ) : bodyStep ? (
              <>
                <Text
                  style={{
                    color: colors.foreground,
                    fontSize: 30,
                    fontWeight: "600",
                  }}
                >
                  {t("Deine Körperdaten", "Your body details", "Twoje dane")}
                </Text>
                <Text style={{ color: colors.muted, fontSize: 15 }}>
                  {t(
                    "Freiwillig. Für BMI und geschätzte Ernährung im Tagebuch.",
                    "Optional. For BMI and nutrition estimates in your journal.",
                    "Dobrowolne. Do BMI i szacunków żywieniowych w dzienniku.",
                  )}
                </Text>
                {[
                  {
                    label: t("Gewicht (kg)", "Weight (kg)", "Waga (kg)"),
                    value: weight,
                    set: setWeight,
                  },
                  {
                    label: t("Größe (cm)", "Height (cm)", "Wzrost (cm)"),
                    value: height,
                    set: setHeight,
                  },
                  {
                    label: t(
                      "Geburtstag (TT.MM.JJJJ)",
                      "Birthday (DD.MM.YYYY)",
                      "Data urodzenia (DD.MM.RRRR)",
                    ),
                    value: birthday,
                    set: setBirthday,
                  },
                ].map((field, index) => (
                  <View key={field.label} style={{ gap: 6 }}>
                    <Text style={{ color: colors.muted }}>{field.label}</Text>
                    <TextInput
                      accessibilityLabel={field.label}
                      value={field.value}
                      onChangeText={field.set}
                      keyboardType={index === 2 ? "default" : "decimal-pad"}
                      style={{
                        minHeight: 54,
                        borderRadius: design.radius.input,
                        borderCurve: "continuous",
                        backgroundColor: design.colors.surface,
                        color: colors.foreground,
                        fontSize: 20,
                        paddingHorizontal: 16,
                      }}
                    />
                  </View>
                ))}
                <MotionPressable
                  accessibilityRole="switch"
                  accessibilityLabel={t(
                    "Ernährungsrichtwerte anzeigen",
                    "Show nutrition estimates",
                    "Pokaż szacunki żywieniowe",
                  )}
                  accessibilityState={{ checked: coach.nutrition }}
                  onPress={() =>
                    setCoach((current) => ({
                      ...current,
                      nutrition: !current.nutrition,
                    }))
                  }
                  style={choiceStyle(coach.nutrition)}
                >
                  <View style={{ flex: 1, gap: 5 }}>
                    <Text
                      style={{ color: colors.foreground, fontWeight: "600" }}
                    >
                      {t(
                        "Ernährungsrichtwerte anzeigen",
                        "Show nutrition estimates",
                        "Pokaż szacunki żywieniowe",
                      )}
                    </Text>
                    <Text style={{ color: colors.muted, fontSize: 13 }}>
                      {t(
                        "Nur für gesunde Erwachsene, nicht bei Schwangerschaft, Stillzeit, Essstörung oder medizinisch angepasster Ernährung.",
                        "For healthy adults only, not during pregnancy, breastfeeding, an eating disorder or medically managed nutrition.",
                        "Tylko dla zdrowych dorosłych, nie w ciąży, podczas karmienia, zaburzeń odżywiania ani diety medycznej.",
                      )}
                    </Text>
                  </View>
                  <IconSymbol
                    name={coach.nutrition ? "checkmark.circle.fill" : "circle"}
                    color={
                      coach.nutrition ? design.colors.accent : colors.muted
                    }
                    size={22}
                  />
                </MotionPressable>
                {error ? (
                  <Text
                    accessibilityRole="alert"
                    style={{ color: design.colors.danger }}
                  >
                    {error}
                  </Text>
                ) : null}
              </>
            ) : review ? (
              <>
                <Text
                  style={{
                    color: colors.foreground,
                    fontSize: 30,
                    fontWeight: "600",
                  }}
                >
                  {t(
                    "Dein Trainingsplan",
                    "Your training plan",
                    "Twój plan treningowy",
                  )}
                </Text>
                <Text style={{ color: colors.muted }}>
                  {coach.days}{" "}
                  {t("Tage pro Woche", "days per week", "dni w tygodniu")} ·{" "}
                  {coach.minutes} min
                </Text>
                {plans.map((plan, index) => (
                  <View
                    key={plan.id}
                    style={{
                      padding: 16,
                      borderRadius: design.radius.card,
                      borderCurve: "continuous",
                      backgroundColor: design.colors.surface,
                      gap: 8,
                    }}
                  >
                    <Text style={{ color: design.colors.accent, fontSize: 13 }}>
                      {local(dayLabels[days[index]], language)}
                    </Text>
                    <Text
                      style={{
                        color: colors.foreground,
                        fontSize: 20,
                        fontWeight: "600",
                      }}
                    >
                      {plan.title}
                    </Text>
                    {plan.exercises.map((exercise) => (
                      <Text
                        key={exercise.id}
                        style={{ color: colors.muted, fontSize: 14 }}
                      >
                        {exercise.name} ·{" "}
                        {exercise.kind === "cardio"
                          ? `${(exercise.cardio?.durationSeconds ?? 0) / 60} min`
                          : `${exercise.sets} × ${exercise.reps}`}
                      </Text>
                    ))}
                  </View>
                ))}
                <MotionPressable
                  accessibilityRole="switch"
                  accessibilityLabel={t(
                    "Vorgeschlagene Trainingstage im Tagebuch setzen",
                    "Set suggested training days in journal",
                    "Ustaw sugerowane dni treningowe w dzienniku",
                  )}
                  accessibilityState={{ checked: applyDays }}
                  onPress={() => setApplyDays((value) => !value)}
                  disabled={busy}
                  style={choiceStyle(applyDays)}
                >
                  <Text style={{ flex: 1, color: colors.foreground }}>
                    {t(
                      "Vorgeschlagene Trainingstage im Tagebuch setzen",
                      "Set suggested training days in journal",
                      "Ustaw sugerowane dni treningowe w dzienniku",
                    )}
                  </Text>
                  <IconSymbol
                    name={applyDays ? "checkmark.circle.fill" : "circle"}
                    color={applyDays ? design.colors.accent : colors.muted}
                    size={22}
                  />
                </MotionPressable>
                {nutrition ? (
                  <View
                    style={{
                      padding: 16,
                      borderRadius: design.radius.card,
                      borderCurve: "continuous",
                      backgroundColor: design.colors.surface,
                      gap: 6,
                    }}
                  >
                    <Text style={{ color: colors.muted }}>
                      {t(
                        "Geschätzter Tagesbedarf",
                        "Estimated daily targets",
                        "Szacowane cele dzienne",
                      )}
                    </Text>
                    <Text
                      style={{
                        color: colors.foreground,
                        fontSize: 22,
                        fontWeight: "600",
                      }}
                    >
                      {nutrition.caloriesLow}–{nutrition.caloriesHigh} kcal ·{" "}
                      {nutrition.proteinLow}–{nutrition.proteinHigh} g{" "}
                      {t("Eiweiß", "protein", "białka")}
                    </Text>
                  </View>
                ) : null}
                <Text style={{ color: colors.muted, fontSize: 13 }}>
                  {t(
                    "Starte mit leichtem, gut kontrollierbarem Gewicht. Bestehende Pläne bleiben erhalten; alle neuen Übungen sind später bearbeitbar.",
                    "Start with a light, manageable weight. Existing plans are kept and new exercises remain editable.",
                    "Zacznij od lekkiego, kontrolowanego ciężaru. Istniejące plany pozostaną, nowe ćwiczenia można edytować.",
                  )}
                </Text>
                <MotionPressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() => void save(true)}
                  style={{ minHeight: 44, justifyContent: "center" }}
                >
                  <Text style={{ color: colors.muted, textAlign: "center" }}>
                    {t(
                      "Nur Angaben speichern",
                      "Save details only",
                      "Zapisz tylko dane",
                    )}
                  </Text>
                </MotionPressable>
              </>
            ) : null}
          </Animated.View>
        )}
      </ScrollView>
      {ready ? (
        <MotionPressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => (review ? void save() : next())}
          style={{
            minHeight: 55,
            borderRadius: design.radius.round,
            borderCurve: "continuous",
            backgroundColor: design.colors.action,
            alignItems: "center",
            justifyContent: "center",
            marginVertical: 10,
            paddingHorizontal: 16,
            paddingVertical: 12,
            opacity: busy ? 0.5 : 1,
          }}
        >
          <Text
            style={{
              color: design.colors.onAction,
              fontSize: 16,
              fontWeight: "600",
            }}
          >
            {review
              ? t(
                  "Trainingsplan hinzufügen",
                  "Add training plan",
                  "Dodaj plan treningowy",
                )
              : bodyStep
                ? t("Plan erstellen", "Create plan", "Utwórz plan")
                : t("Weiter", "Continue", "Dalej")}
          </Text>
        </MotionPressable>
      ) : null}
    </ScreenContainer>
  );
}
