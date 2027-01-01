import { useCallback, useEffect, useRef, useState } from "react";
import { Text, TextInput, View } from "react-native";
import { useColors } from "@/hooks/use-colors";
import { useLanguage, usesDecimalComma } from "@/lib/i18n";
import { ZAYMAX_DESIGN } from "@/constants/zaymax-design";
import { CARDIO_LIMITS, parseCardioInput } from "@/lib/cardio";
import type { CardioValues } from "@/lib/workouts";

export function CardioFields({
  value,
  onChange,
  planned = false,
  disabled = false,
  durationDisabled = false,
  id,
  onInputFocusChange,
}: {
  value: CardioValues;
  onChange: (patch: Partial<CardioValues>) => void;
  planned?: boolean;
  disabled?: boolean;
  durationDisabled?: boolean;
  id: string;
  onInputFocusChange?: (id: string, focused: boolean) => void;
}) {
  const { t } = useLanguage();
  return (
    <View
      style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 16 }}
    >
      <CardioField
        id={`${id}:duration`}
        label={
          planned
            ? t("Zieldauer (min)", "Target time (min)", "Docelowy czas (min)")
            : t("Dauer (min)", "Duration (min)", "Czas (min)")
        }
        value={value.durationSeconds / 60}
        max={CARDIO_LIMITS.durationSeconds / 60}
        disabled={disabled || durationDisabled}
        onChange={(n) =>
          onChange({ durationSeconds: Math.round((n ?? 0) * 60) })
        }
        onInputFocusChange={onInputFocusChange}
      />
      <CardioField
        id={`${id}:distance`}
        label={
          planned
            ? t(
                "Zielstrecke (km)",
                "Target distance (km)",
                "Docelowy dystans (km)",
              )
            : t("Strecke (km)", "Distance (km)", "Dystans (km)")
        }
        value={value.distanceKm}
        max={CARDIO_LIMITS.distanceKm}
        optional
        disabled={disabled}
        onChange={(n) => onChange({ distanceKm: n })}
        onInputFocusChange={onInputFocusChange}
      />
      <CardioField
        id={`${id}:speed`}
        label={
          planned
            ? t(
                "Zieltempo (km/h)",
                "Target speed (km/h)",
                "Docelowa prędkość (km/h)",
              )
            : t("Tempo (km/h)", "Speed (km/h)", "Prędkość (km/h)")
        }
        value={value.speedKmh}
        max={CARDIO_LIMITS.speedKmh}
        optional
        disabled={disabled}
        onChange={(n) => onChange({ speedKmh: n })}
        onInputFocusChange={onInputFocusChange}
      />
      <CardioField
        id={`${id}:incline`}
        label={t("Steigung (%)", "Incline (%)", "Nachylenie (%)")}
        value={value.inclinePercent}
        max={CARDIO_LIMITS.inclinePercent}
        optional
        disabled={disabled}
        onChange={(n) => onChange({ inclinePercent: n })}
        onInputFocusChange={onInputFocusChange}
      />
    </View>
  );
}

function CardioField({
  id,
  label,
  value,
  max,
  optional,
  disabled,
  onChange,
  onInputFocusChange,
}: {
  id: string;
  label: string;
  value?: number;
  max: number;
  optional?: boolean;
  disabled?: boolean;
  onChange: (value: number | undefined) => void;
  onInputFocusChange?: (id: string, focused: boolean) => void;
}) {
  const colors = useColors("dark");
  const { language, t } = useLanguage();
  const format = useCallback(
    (n?: number) =>
      n === undefined || !Number.isFinite(n) || (n === 0 && !optional)
        ? ""
        : String(Number(n.toFixed(2))).replace(
            ".",
            usesDecimalComma(language) ? "," : ".",
          ),
    [language, optional],
  );
  const [text, setText] = useState(() => format(value));
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current && Number.isFinite(value ?? 0)) setText(format(value));
  }, [value, format]);
  useEffect(
    () => () => {
      if (focused.current) onInputFocusChange?.(id, false);
    },
    [id, onInputFocusChange],
  );
  const invalid =
    text.trim() !== "" &&
    (!Number.isFinite(value) || value! < 0 || value! > max);
  return (
    <View style={{ flex: 1, minWidth: 120 }}>
      <Text style={{ color: colors.muted, fontSize: 13, marginBottom: 8 }}>
        {label}
      </Text>
      <TextInput
        testID={`cardio-field-${id}`}
        accessibilityLabel={label}
        editable={!disabled}
        value={text}
        keyboardType="decimal-pad"
        selectTextOnFocus
        placeholder={optional ? t("Optional", "Optional", "Opcjonalnie") : "0"}
        placeholderTextColor={colors.muted}
        onFocus={() => {
          focused.current = true;
          onInputFocusChange?.(id, true);
        }}
        onBlur={() => {
          focused.current = false;
          onInputFocusChange?.(id, false);
        }}
        onChangeText={(next) => {
          setText(next);
          onChange(parseCardioInput(next, optional));
        }}
        style={{
          minHeight: 50,
          color: colors.foreground,
          fontSize: 20,
          fontVariant: ["tabular-nums"],
          paddingHorizontal: 14,
          paddingVertical: 10,
          borderRadius: ZAYMAX_DESIGN.radius.input,
          borderCurve: "continuous",
          backgroundColor: ZAYMAX_DESIGN.colors.surfaceSoft,
          borderWidth: 1,
          borderColor: invalid ? ZAYMAX_DESIGN.colors.danger : "transparent",
          opacity: disabled ? 0.5 : 1,
        }}
      />
      {invalid ? (
        <Text
          style={{
            color: ZAYMAX_DESIGN.colors.danger,
            fontSize: 12,
            marginTop: 4,
          }}
        >
          0–{max}
        </Text>
      ) : null}
    </View>
  );
}
