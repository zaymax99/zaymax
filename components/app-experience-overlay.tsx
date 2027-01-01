import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter, type Href } from "expo-router";
import {
  AppState,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Alert } from "@/lib/app-alert";
import Animated, {
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";

import { GlassMaterial } from "@/components/glass-material";
import { ProfileForm } from "@/components/profile-form";
import { KeyboardDismissButton } from "@/components/keyboard-dismiss-button";
import { MotionPressable } from "@/components/motion-pressable";
import { ZAYMAX_DESIGN } from "@/constants/zaymax-design";
import { useColors } from "@/hooks/use-colors";
import { useGlassPreferences } from "@/lib/glass-preferences";
import { hapticSuccess, hapticTap, hapticWarning } from "@/lib/haptics";
import { useLanguage } from "@/lib/i18n";
import {
  BIRTHDAY_CELEBRATION_KEY,
  isBirthdayToday,
  loadProfile,
  saveProfile,
  type UserProfile,
} from "@/lib/profile";
import {
  getProfileGeneration,
  isProfileGenerationCurrent,
  runProfileTask,
  subscribeToProfileReplacement,
} from "@/lib/profile-tasks";
import { loadActiveSession, loadWorkouts } from "@/lib/workouts";

const CONFETTI_COLORS = [
  ZAYMAX_DESIGN.colors.action,
  ZAYMAX_DESIGN.colors.gold,
  "#B8B8BE",
  ZAYMAX_DESIGN.colors.goldBright,
];

export function AppExperienceOverlay() {
  const colors = useColors("dark");
  const { reduceMotion } = useGlassPreferences();
  // RN Web keeps a closing "fade" Modal mounted (and painted at its first
  // keyframe) until the CSS `animationend` event fires. Background tabs and
  // hidden panes produce no animation frames, so skipping or saving left the
  // dialog on screen although the profile was already stored. Close web
  // overlays immediately; the card keeps its own entrance animation.
  const modalAnimation =
    reduceMotion || Platform.OS === "web" ? "none" : "fade";
  const { t } = useLanguage();
  const pathname = usePathname();
  const router = useRouter();
  const isActiveWorkout = pathname.startsWith("/workout/active/");
  const isActiveWorkoutRef = useRef(isActiveWorkout);
  isActiveWorkoutRef.current = isActiveWorkout;
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const onboardingVisibleRef = useRef(showOnboarding);
  onboardingVisibleRef.current = showOnboarding;
  const [showBirthday, setShowBirthday] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const profileSaveRef = useRef(false);
  const birthdayCheckRef = useRef(false);
  const profileGeneration = useRef(getProfileGeneration());
  const onboardingGeneration = useRef(getProfileGeneration());

  const maybeOpenBirthday = useCallback(
    async (nextProfile: UserProfile, dataGeneration: number) => {
      if (isActiveWorkoutRef.current) return;
      if (!isProfileGenerationCurrent(dataGeneration)) return;
      const checkedAt = new Date();
      if (!isBirthdayToday(nextProfile.birthDate, checkedAt)) return;
      if (birthdayCheckRef.current) return;
      birthdayCheckRef.current = true;
      const token = `${checkedAt.getFullYear()}-${nextProfile.birthDate}`;
      const stillEligible = () => {
        const now = new Date();
        return (
          isProfileGenerationCurrent(dataGeneration) &&
          !isActiveWorkoutRef.current &&
          now.getFullYear() === checkedAt.getFullYear() &&
          isBirthdayToday(nextProfile.birthDate, now)
        );
      };
      try {
        const claimed = await runProfileTask(
          async () => {
            const lastToken = await AsyncStorage.getItem(
              BIRTHDAY_CELEBRATION_KEY,
            );
            // The queued read may finish after midnight or after starting a
            // workout. Do not consume a greeting that cannot be shown now.
            if (lastToken === token || !stillEligible()) return false;
            await AsyncStorage.setItem(BIRTHDAY_CELEBRATION_KEY, token);
            return true;
          },
          { generation: dataGeneration },
        );
        if (!claimed) return;
        if (!stillEligible()) {
          // A route/day change can also happen during the write itself. Release
          // only this invisible claim, never a reset/import or someone else's.
          await runProfileTask(
            async () => {
              if (
                (await AsyncStorage.getItem(BIRTHDAY_CELEBRATION_KEY)) === token
              )
                await AsyncStorage.removeItem(BIRTHDAY_CELEBRATION_KEY);
            },
            { generation: dataGeneration },
          );
          return;
        }
        hapticSuccess();
        setShowBirthday(true);
      } catch {
        // A celebration must never block normal app use.
      } finally {
        birthdayCheckRef.current = false;
      }
    },
    [],
  );

  useEffect(() => {
    const dataGeneration = getProfileGeneration();
    void Promise.all([loadProfile(), loadActiveSession(), loadWorkouts()])
      .then(async ([loaded, activeSession, workouts]) => {
        if (!isProfileGenerationCurrent(dataGeneration)) return;
        profileGeneration.current = dataGeneration;
        setProfile(loaded);
        const hasValidActiveWorkout = workouts.some(
          (workout) => workout.id === activeSession?.workoutId,
        );
        if (hasValidActiveWorkout || isActiveWorkoutRef.current) return;
        if (!loaded.onboardingCompleted) {
          onboardingGeneration.current = dataGeneration;
          setShowOnboarding(true);
          return;
        }
        await maybeOpenBirthday(loaded, dataGeneration);
      })
      .catch(() => {
        // Leave overlays closed if profile storage cannot be read.
      });
  }, [maybeOpenBirthday]);

  useEffect(() => {
    if (isActiveWorkout) {
      setShowOnboarding(false);
      setShowBirthday(false);
      return;
    }
    if (!profile) return;
    if (!profile.onboardingCompleted) {
      setShowOnboarding(true);
      return;
    }
    void maybeOpenBirthday(profile, profileGeneration.current);
  }, [isActiveWorkout, maybeOpenBirthday, profile]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (
        state !== "active" ||
        onboardingVisibleRef.current ||
        profileSaveRef.current
      )
        return;
      const dataGeneration = getProfileGeneration();
      void loadProfile()
        .then((loaded) => {
          // ProfileForm resets its draft when this object changes. Returning
          // from another app must not replace an open or saving onboarding form.
          if (
            !isProfileGenerationCurrent(dataGeneration) ||
            onboardingVisibleRef.current ||
            profileSaveRef.current
          )
            return;
          profileGeneration.current = dataGeneration;
          setProfile(loaded);
          if (loaded.onboardingCompleted)
            void maybeOpenBirthday(loaded, dataGeneration);
        })
        .catch(() => {
          // App resume must remain usable even if profile storage is unavailable.
        });
    });
    return () => subscription.remove();
  }, [maybeOpenBirthday]);

  useEffect(
    () =>
      subscribeToProfileReplacement((dataGeneration) => {
        // This overlay lives outside the navigation stack, so reset/import does
        // not remount it. Close old overlays and load the authoritative profile.
        setShowBirthday(false);
        void loadProfile()
          .then((loaded) => {
            if (!isProfileGenerationCurrent(dataGeneration)) return;
            profileGeneration.current = dataGeneration;
            onboardingGeneration.current = dataGeneration;
            setProfile(loaded);
            if (isActiveWorkoutRef.current) {
              setShowOnboarding(false);
              return;
            }
            setShowOnboarding(!loaded.onboardingCompleted);
            if (loaded.onboardingCompleted)
              void maybeOpenBirthday(loaded, dataGeneration);
          })
          .catch(() => {
            // Keep the app usable if local storage is temporarily unavailable.
          });
      }),
    [maybeOpenBirthday],
  );

  async function completeOnboarding(
    values: Pick<UserProfile, "weightKg" | "heightCm" | "birthDate">,
  ) {
    if (profileSaveRef.current) return;
    profileSaveRef.current = true;
    setProfileSaving(true);
    try {
      const saveGeneration = onboardingGeneration.current;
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
        profileGeneration.current = dataGeneration;
        onboardingGeneration.current = dataGeneration;
        setProfile(replacement);
        setShowOnboarding(!replacement.onboardingCompleted);
        return;
      }
      if (!isProfileGenerationCurrent(saveGeneration)) return;
      profileGeneration.current = saveGeneration;
      setProfile(next);
      setShowOnboarding(false);
      hapticSuccess();
      await maybeOpenBirthday(next, saveGeneration);
    } catch {
      showProfileSaveError();
    } finally {
      profileSaveRef.current = false;
      setProfileSaving(false);
    }
  }

  async function skipOnboarding(openCoach = false) {
    if (profileSaveRef.current) return;
    profileSaveRef.current = true;
    setProfileSaving(true);
    try {
      const saveGeneration = onboardingGeneration.current;
      const next = await saveProfile(
        {
          ...profile,
          onboardingCompleted: true,
        },
        saveGeneration,
      );
      if (!next) {
        const dataGeneration = getProfileGeneration();
        const replacement = await loadProfile();
        if (!isProfileGenerationCurrent(dataGeneration)) return;
        profileGeneration.current = dataGeneration;
        onboardingGeneration.current = dataGeneration;
        setProfile(replacement);
        setShowOnboarding(!replacement.onboardingCompleted);
        return;
      }
      if (!isProfileGenerationCurrent(saveGeneration)) return;
      profileGeneration.current = saveGeneration;
      setProfile(next);
      setShowOnboarding(false);
      hapticTap();
      if (openCoach) router.push("/training-coach" as Href);
    } catch {
      showProfileSaveError();
    } finally {
      profileSaveRef.current = false;
      setProfileSaving(false);
    }
  }

  function showProfileSaveError() {
    hapticWarning();
    Alert.alert(
      t("Daten nicht gespeichert", "Data not saved", "Nie zapisano danych"),
      t(
        "Bitte versuche es erneut. Deine Eingaben bleiben geöffnet.",
        "Please try again. Your entries will remain open.",
        "Spróbuj ponownie. Wprowadzone dane pozostaną otwarte.",
      ),
    );
  }

  return (
    <>
      <Modal
        visible={showOnboarding}
        transparent
        animationType={modalAnimation}
        onRequestClose={() => void skipOnboarding()}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={styles.overlay}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            style={styles.onboardingScroll}
            contentContainerStyle={styles.onboardingScrollContent}
          >
            <Animated.View
              entering={
                reduceMotion
                  ? undefined
                  : FadeInDown.duration(ZAYMAX_DESIGN.motion.standard)
              }
              style={[
                styles.onboardingCard,
                {
                  position: "relative",
                  overflow: "hidden",
                  borderColor: colors.border,
                  backgroundColor: "transparent",
                },
              ]}
            >
              <GlassMaterial
                raised
                intensity={34}
                radius={ZAYMAX_DESIGN.radius.hero}
              />
              <View style={styles.stepPill}>
                <Text
                  style={{
                    color: colors.background,
                    ...ZAYMAX_DESIGN.typography.eyebrow,
                  }}
                >
                  {t("Zaymax Start", "Zaymax Start", "Start Zaymax")}
                </Text>
              </View>
              <Text
                style={[styles.onboardingTitle, { color: colors.foreground }]}
              >
                {t("Schön, dass du da bist.", "Great to have you here.")}
              </Text>
              <Text style={[styles.onboardingText, { color: colors.muted }]}>
                {t(
                  "Mit drei Angaben kann Zaymax deinen BMI anzeigen und deinen Geburtstag mit dir feiern.",
                  "With three details, Zaymax can show your BMI and celebrate your birthday with you.",
                )}
              </Text>
              <MotionPressable
                accessibilityRole="button"
                accessibilityLabel={t(
                  "Trainingsassistent starten",
                  "Start training coach",
                  "Uruchom asystenta treningowego",
                )}
                disabled={profileSaving}
                accessibilityState={{ disabled: profileSaving }}
                onPress={() => void skipOnboarding(true)}
                style={{
                  minHeight: 50,
                  marginTop: 8,
                  paddingHorizontal: 12,
                  borderRadius: ZAYMAX_DESIGN.radius.round,
                  borderCurve: "continuous",
                  backgroundColor: ZAYMAX_DESIGN.colors.accentSoft,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text
                  style={{
                    color: ZAYMAX_DESIGN.colors.accent,
                    fontWeight: "600",
                    textAlign: "center",
                  }}
                >
                  {t(
                    "Persönlichen Trainingsplan erstellen",
                    "Create a personal training plan",
                    "Utwórz osobisty plan treningowy",
                  )}
                </Text>
              </MotionPressable>
              <ProfileForm
                initialProfile={profile ?? undefined}
                submitLabel={t("Profil speichern", "Save profile")}
                onSubmit={completeOnboarding}
              />
              <MotionPressable
                accessibilityLabel={t(
                  "Onboarding überspringen",
                  "Skip onboarding",
                )}
                accessibilityState={{ disabled: profileSaving }}
                disabled={profileSaving}
                onPress={() => void skipOnboarding()}
                style={({ pressed }) => ({
                  minHeight: 44,
                  marginTop: 4,
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: ZAYMAX_DESIGN.radius.round,
                  borderCurve: "continuous",
                  opacity: profileSaving ? 0.45 : pressed ? 0.55 : 1,
                })}
              >
                <Text
                  style={{
                    ...ZAYMAX_DESIGN.typography.button,
                    color: colors.muted,
                  }}
                >
                  {t("Jetzt überspringen", "Skip for now")}
                </Text>
              </MotionPressable>
            </Animated.View>
          </ScrollView>
          <KeyboardDismissButton />
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        visible={showBirthday}
        transparent
        animationType={modalAnimation}
        onRequestClose={() => setShowBirthday(false)}
      >
        <View
          style={[
            styles.overlay,
            { backgroundColor: ZAYMAX_DESIGN.colors.overlay },
          ]}
        >
          <BirthdayEffects animated={!reduceMotion} />
          <ScrollView
            showsVerticalScrollIndicator={false}
            style={styles.birthdayScroll}
            contentContainerStyle={styles.birthdayScrollContent}
          >
            <Animated.View
              entering={
                reduceMotion
                  ? undefined
                  : FadeInDown.duration(ZAYMAX_DESIGN.motion.standard)
              }
              style={[
                styles.birthdayCard,
                { position: "relative", overflow: "hidden" },
              ]}
            >
              <GlassMaterial
                raised
                intensity={34}
                radius={ZAYMAX_DESIGN.radius.hero}
              />
              <Text style={styles.birthdayEmoji}>✦</Text>
              <Text style={styles.birthdayEyebrow}>
                {t(
                  "Zaymax feiert dich",
                  "Zaymax celebrates you",
                  "Zaymax świętuje z tobą",
                )}
              </Text>
              <Text style={styles.birthdayTitle}>
                {t("Alles Gute zum Geburtstag", "Happy Birthday")}
              </Text>
              <Text style={styles.birthdayWish}>
                {t("wünscht dir Zaymax", "from everyone at Zaymax")}
              </Text>
              <MotionPressable
                accessibilityLabel={t(
                  "Geburtstagsgruß schließen",
                  "Close birthday greeting",
                )}
                onPress={() => {
                  hapticSuccess();
                  setShowBirthday(false);
                }}
                style={({ pressed }) => ({
                  minHeight: 50,
                  marginTop: 24,
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: ZAYMAX_DESIGN.radius.round,
                  borderCurve: "continuous",
                  backgroundColor: ZAYMAX_DESIGN.colors.action,
                  paddingHorizontal: 28,
                  opacity: pressed ? 0.78 : 1,
                })}
              >
                <Text
                  style={{
                    color: ZAYMAX_DESIGN.colors.background,
                    ...ZAYMAX_DESIGN.typography.button,
                  }}
                >
                  {t("Feiern", "Celebrate")}
                </Text>
              </MotionPressable>
            </Animated.View>
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}

function BirthdayEffects({ animated }: { animated: boolean }) {
  return (
    <View
      style={[StyleSheet.absoluteFill, { overflow: "hidden" }]}
      pointerEvents="none"
    >
      {Array.from({ length: 4 }, (_, index) => (
        <FloatingBalloon key={index} index={index} animated={animated} />
      ))}
      {Array.from({ length: 22 }, (_, index) => (
        <FallingConfetti key={index} index={index} animated={animated} />
      ))}
    </View>
  );
}

function FloatingBalloon({
  index,
  animated,
}: {
  index: number;
  animated: boolean;
}) {
  const travel = useSharedValue(0);
  useEffect(() => {
    if (!animated) {
      travel.value = 0;
      return;
    }
    travel.value = withDelay(
      index * 240,
      withRepeat(
        withSequence(
          withTiming(1, { duration: 2200 + index * 180 }),
          withTiming(0, { duration: 2200 + index * 180 }),
        ),
        -1,
      ),
    );
  }, [animated, index, travel]);
  const style = useAnimatedStyle(() => ({
    transform: [
      { translateY: -30 * travel.value },
      { rotate: `${index % 2 ? -6 : 6}deg` },
    ],
  }));
  return (
    <Animated.View
      style={[
        {
          position: "absolute",
          left: index % 2 ? undefined : 15 + index * 18,
          right: index % 2 ? 8 + index * 17 : undefined,
          bottom: 90 + index * 105,
          width: 46 - index * 2,
          height: 46 - index * 2,
          alignItems: "center",
          justifyContent: "center",
          borderRadius: ZAYMAX_DESIGN.radius.round,
          borderCurve: "continuous",
          borderWidth: 1,
          borderColor: ZAYMAX_DESIGN.colors.borderStrong,
          backgroundColor: ZAYMAX_DESIGN.colors.surfaceSoft,
        },
        style,
      ]}
    >
      <Text
        style={{
          color: CONFETTI_COLORS[index % CONFETTI_COLORS.length],
          fontSize: 16,
          fontWeight: "700",
        }}
      >
        ✦
      </Text>
    </Animated.View>
  );
}

function FallingConfetti({
  index,
  animated,
}: {
  index: number;
  animated: boolean;
}) {
  const travel = useSharedValue(0);
  useEffect(() => {
    if (!animated) {
      travel.value = 0;
      return;
    }
    travel.value = withDelay(
      (index % 8) * 110,
      withRepeat(withTiming(1, { duration: 1800 + (index % 5) * 180 }), -1),
    );
  }, [animated, index, travel]);
  const style = useAnimatedStyle(() => ({
    opacity: travel.value < 0.08 ? travel.value * 12 : 1 - travel.value * 0.35,
    transform: [
      { translateY: 820 * travel.value },
      { rotate: `${360 * travel.value}deg` },
    ],
  }));
  return (
    <Animated.View
      style={[
        {
          position: "absolute",
          top: -18 - (index % 4) * 40,
          left: `${4 + ((index * 17) % 92)}%`,
          width: index % 3 === 0 ? 4 : 3,
          height: index % 3 === 0 ? 4 : 3,
          borderRadius: 999,
          backgroundColor: CONFETTI_COLORS[index % CONFETTI_COLORS.length],
        },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: ZAYMAX_DESIGN.colors.overlay,
    padding: 20,
  },
  onboardingScroll: {
    width: "100%",
  },
  onboardingScrollContent: {
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
  },
  onboardingCard: {
    width: "100%",
    maxWidth: 460,
    borderRadius: ZAYMAX_DESIGN.radius.hero,
    borderCurve: "continuous",
    borderWidth: 1,
    padding: 22,
    ...ZAYMAX_DESIGN.shadow,
  },
  birthdayScroll: {
    width: "100%",
    flex: 1,
  },
  birthdayScrollContent: {
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
  },
  stepPill: {
    alignSelf: "flex-start",
    borderRadius: ZAYMAX_DESIGN.radius.round,
    borderCurve: "continuous",
    backgroundColor: ZAYMAX_DESIGN.colors.action,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  onboardingTitle: {
    marginTop: 18,
    ...ZAYMAX_DESIGN.typography.pageTitle,
  },
  onboardingText: {
    marginTop: 8,
    ...ZAYMAX_DESIGN.typography.body,
  },
  birthdayCard: {
    width: "100%",
    maxWidth: 430,
    alignItems: "center",
    borderRadius: ZAYMAX_DESIGN.radius.hero,
    borderCurve: "continuous",
    borderWidth: 1,
    borderColor: ZAYMAX_DESIGN.colors.borderStrong,
    backgroundColor: "transparent",
    paddingHorizontal: 26,
    paddingVertical: 34,
    ...ZAYMAX_DESIGN.shadow,
  },
  birthdayEmoji: {
    color: ZAYMAX_DESIGN.colors.gold,
    fontSize: 16,
  },
  birthdayEyebrow: {
    marginTop: 15,
    color: ZAYMAX_DESIGN.colors.muted,
    ...ZAYMAX_DESIGN.typography.eyebrow,
  },
  birthdayTitle: {
    marginTop: 14,
    color: ZAYMAX_DESIGN.colors.action,
    fontSize: 33,
    fontStyle: "italic",
    fontWeight: "700",
    lineHeight: 39,
    textAlign: "center",
  },
  birthdayWish: {
    marginTop: 9,
    color: "#96969D",
    fontSize: 18,
    fontStyle: "italic",
    textAlign: "center",
  },
});
