import { useEffect, useRef, useState } from "react";
import { Keyboard, Text, TextInput, View } from "react-native";

import { useColors } from "@/hooks/use-colors";
import { MotionPressable } from "@/components/motion-pressable";
import { ZAYMAX_DESIGN } from "@/constants/zaymax-design";
import { hapticAction, hapticTap, hapticWarning } from "@/lib/haptics";
import { useLanguage, usesDecimalComma } from "@/lib/i18n";
import {
  formatBirthDateInput,
  parseBirthDateInput,
  parseDecimalInput,
  type UserProfile,
} from "@/lib/profile";

export function ProfileForm({
  initialProfile,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initialProfile?: Partial<UserProfile>;
  submitLabel: string;
  onSubmit: (
    profile: Pick<UserProfile, "weightKg" | "heightCm" | "birthDate">,
  ) => void | Promise<void>;
  onCancel?: () => void;
}) {
  const colors = useColors("dark");
  const { language, t } = useLanguage();
  const [weight, setWeight] = useState("");
  const [height, setHeight] = useState("");
  const [birthday, setBirthday] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  useEffect(() => {
    setWeight(
      initialProfile?.weightKg
        ? String(initialProfile.weightKg).replace(
            ".",
            usesDecimalComma(language) ? "," : ".",
          )
        : "",
    );
    setHeight(
      initialProfile?.heightCm
        ? String(initialProfile.heightCm).replace(
            ".",
            usesDecimalComma(language) ? "," : ".",
          )
        : "",
    );
    setBirthday(formatBirthDateInput(initialProfile?.birthDate));
  }, [initialProfile, language]);

  async function submit() {
    if (submittingRef.current) return;
    const weightKg = parseDecimalInput(weight);
    const heightCm = parseDecimalInput(height);
    const birthDate = parseBirthDateInput(birthday);
    if (weightKg < 20 || weightKg > 500) {
      hapticWarning();
      setError(
        t(
          "Bitte gib ein gültiges Gewicht ein.",
          "Please enter a valid weight.",
        ),
      );
      return;
    }
    if (heightCm < 80 || heightCm > 250) {
      hapticWarning();
      setError(
        t("Bitte gib eine gültige Größe ein.", "Please enter a valid height."),
      );
      return;
    }
    if (!birthDate) {
      hapticWarning();
      setError(
        t(
          "Bitte gib deinen Geburtstag als TT.MM.JJJJ ein.",
          "Please enter your birthday as DD.MM.YYYY.",
        ),
      );
      return;
    }
    setError("");
    Keyboard.dismiss();
    hapticAction();
    submittingRef.current = true;
    setSubmitting(true);
    try {
      await onSubmit({ weightKg, heightCm, birthDate });
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <View>
      <ProfileField
        label={t("Wie viel wiegst du?", "How much do you weigh?")}
        suffix="kg"
        value={weight}
        onChangeText={setWeight}
        placeholder={usesDecimalComma(language) ? "75,5" : "75.5"}
        colors={colors}
        editable={!submitting}
      />
      <ProfileField
        label={t("Wie groß bist du?", "How tall are you?")}
        suffix="cm"
        value={height}
        onChangeText={setHeight}
        placeholder="180"
        colors={colors}
        editable={!submitting}
      />
      <ProfileField
        label={t("Wann hast du Geburtstag?", "When is your birthday?")}
        value={birthday}
        onChangeText={(value) => setBirthday(formatBirthdayDraft(value))}
        placeholder={t("TT.MM.JJJJ", "DD.MM.YYYY")}
        colors={colors}
        birthday
        editable={!submitting}
      />
      {error ? (
        <Text
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={{ marginTop: 12, color: colors.error, fontSize: 13 }}
        >
          {error}
        </Text>
      ) : null}
      <MotionPressable
        accessibilityRole="button"
        accessibilityState={{ disabled: submitting, busy: submitting }}
        disabled={submitting}
        onPress={() => void submit()}
        style={({ pressed }) => ({
          minHeight: 50,
          paddingHorizontal: 12,
          paddingVertical: 12,
          marginTop: 18,
          alignItems: "center",
          justifyContent: "center",
          borderRadius: ZAYMAX_DESIGN.radius.round,
          borderCurve: "continuous",
          backgroundColor: ZAYMAX_DESIGN.colors.action,
          opacity: submitting ? 0.55 : pressed ? 0.72 : 1,
        })}
      >
        <Text
          style={{
            color: colors.background,
            textAlign: "center",
            ...ZAYMAX_DESIGN.typography.button,
          }}
        >
          {submitLabel}
        </Text>
      </MotionPressable>
      {onCancel ? (
        <MotionPressable
          accessibilityRole="button"
          accessibilityState={{ disabled: submitting }}
          disabled={submitting}
          onPress={() => {
            if (submittingRef.current) return;
            hapticTap();
            onCancel();
          }}
          style={({ pressed }) => ({
            minHeight: 44,
            paddingHorizontal: 12,
            paddingVertical: 10,
            marginTop: 5,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: ZAYMAX_DESIGN.radius.round,
            borderCurve: "continuous",
            opacity: submitting ? 0.55 : pressed ? 0.55 : 1,
          })}
        >
          <Text
            style={{ ...ZAYMAX_DESIGN.typography.button, color: colors.muted }}
          >
            {t("Abbrechen", "Cancel")}
          </Text>
        </MotionPressable>
      ) : null}
    </View>
  );
}

function formatBirthdayDraft(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}.${digits.slice(2)}`;
  return `${digits.slice(0, 2)}.${digits.slice(2, 4)}.${digits.slice(4)}`;
}

function ProfileField({
  label,
  suffix,
  value,
  onChangeText,
  placeholder,
  colors,
  birthday = false,
  editable = true,
}: {
  label: string;
  suffix?: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  colors: any;
  birthday?: boolean;
  editable?: boolean;
}) {
  return (
    <View style={{ marginTop: 14 }}>
      <Text
        style={{
          marginBottom: 7,
          color: colors.muted,
          fontSize: 13,
          lineHeight: 18,
          fontWeight: "600",
        }}
      >
        {label}
      </Text>
      <View
        style={{
          minHeight: 50,
          flexDirection: "row",
          alignItems: "center",
          borderRadius: ZAYMAX_DESIGN.radius.input,
          borderCurve: "continuous",
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: ZAYMAX_DESIGN.colors.surfaceSoft,
          paddingHorizontal: 15,
          gap: 10,
        }}
      >
        <TextInput
          accessibilityLabel={label}
          value={value}
          editable={editable}
          onChangeText={onChangeText}
          keyboardType={birthday ? "number-pad" : "decimal-pad"}
          placeholder={placeholder}
          placeholderTextColor={colors.muted}
          maxLength={birthday ? 10 : 6}
          style={{
            minHeight: 50,
            flex: 1,
            minWidth: 0,
            paddingHorizontal: 0,
            paddingVertical: 12,
            color: colors.foreground,
            fontSize: 17,
            lineHeight: 22,
            fontWeight: "600",
            fontVariant: ["tabular-nums"],
          }}
        />
        {suffix ? (
          <Text
            pointerEvents="none"
            style={{
              flexShrink: 0,
              color: colors.muted,
              fontSize: 13,
              fontWeight: "500",
            }}
          >
            {suffix}
          </Text>
        ) : null}
      </View>
    </View>
  );
}
