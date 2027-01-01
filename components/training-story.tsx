import { forwardRef, useMemo, useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";

import { GoldAccent } from "@/components/gold-accent";
import { ZAYMAX_DESIGN } from "@/constants/zaymax-design";
import type { AppLanguage } from "@/lib/i18n";
import {
  trainingStoryCopy,
  type TrainingStoryData,
} from "@/lib/training-story";

const wordmark = require("../assets/images/zaymax-wordmark.png");
const STORY_DESIGN_WIDTH = 360;

export function trainingStoryCaptureSize(platform: string, pixelRatio: number) {
  // RNViewShot iOS uses point-sized UIGraphics contexts; web/Android resize to
  // the supplied pixel dimensions. Both paths must output exactly 1080×1920.
  const ratio =
    platform === "ios" && Number.isFinite(pixelRatio) && pixelRatio > 0
      ? pixelRatio
      : 1;
  return { width: 1080 / ratio, height: 1920 / ratio };
}

export const TrainingStory = forwardRef<
  View,
  {
    data: TrainingStoryData;
    language: AppLanguage;
  }
>(function TrainingStory({ data, language }, ref) {
  const copy = trainingStoryCopy(data, language);
  const hasPersonalBest = data.personalBestCount > 0;
  const hasCardio = (data.cardioDurationSeconds ?? 0) > 0;
  const cardioOnly = hasCardio && data.completedSets === 0;
  const [layoutWidth, setLayoutWidth] = useState(STORY_DESIGN_WIDTH);
  const scale = layoutWidth / STORY_DESIGN_WIDTH;
  const styles = useMemo(() => scaledStoryStyles(scale), [scale]);

  return (
    <View
      ref={ref}
      collapsable={false}
      testID="training-story-canvas"
      style={styles.story}
      onLayout={(event) => {
        const width = event.nativeEvent.layout.width;
        if (width > 0 && Math.abs(width - layoutWidth) > 0.5)
          setLayoutWidth(width);
      }}
    >
      <View style={styles.orbitLarge} />
      <View style={styles.orbitSmall} />

      <View>
        <Text allowFontScaling={false} style={styles.eyebrow}>
          {copy.eyebrow}
        </Text>
        <Text
          allowFontScaling={false}
          numberOfLines={3}
          adjustsFontSizeToFit
          minimumFontScale={0.65}
          style={styles.title}
        >
          {data.workoutTitle}
        </Text>
      </View>

      <View style={styles.durationBlock}>
        <Text
          allowFontScaling={false}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.55}
          style={styles.duration}
        >
          {copy.minutes}
        </Text>
        <Text allowFontScaling={false} style={styles.minuteLabel}>
          {copy.minuteLabel}
        </Text>
      </View>

      <View>
        <View style={styles.statsRow}>
          <StoryMetric
            value={data.exerciseCount}
            label={copy.exerciseLabel}
            styles={styles}
          />
          <View style={styles.divider} />
          <StoryMetric
            value={cardioOnly ? copy.cardioMinutes : data.completedSets}
            label={cardioOnly ? copy.cardioLabel : copy.setLabel}
            styles={styles}
          />
        </View>
        {hasCardio ? (
          <Text allowFontScaling={false} style={styles.cardioSummary}>
            {copy.cardioSummary}
          </Text>
        ) : null}
      </View>

      <View>
        <View style={styles.bestCard}>
          {hasPersonalBest ? (
            <GoldAccent
              variant="dot"
              style={{
                width: 4 * scale,
                height: 4 * scale,
                marginRight: 9 * scale,
              }}
            />
          ) : (
            <View style={styles.bestDot} />
          )}
          <Text allowFontScaling={false} style={styles.bestText}>
            {cardioOnly ? null : data.personalBestCount}
            {cardioOnly ? null : " "}
            {cardioOnly ? copy.cardioCompleteLabel : copy.bestLabel}
          </Text>
        </View>
        {data.skippedExerciseCount > 0 ? (
          <Text allowFontScaling={false} style={styles.skippedText}>
            {data.skippedExerciseCount} {copy.skippedLabel}
          </Text>
        ) : null}
        <Image source={wordmark} resizeMode="contain" style={styles.wordmark} />
      </View>
    </View>
  );
});

function StoryMetric({
  value,
  label,
  styles,
}: {
  value: number | string;
  label: string;
  styles: typeof baseStyles;
}) {
  return (
    <View style={styles.metric}>
      <Text
        allowFontScaling={false}
        numberOfLines={1}
        adjustsFontSizeToFit
        style={styles.metricValue}
      >
        {value}
      </Text>
      <Text allowFontScaling={false} style={styles.metricLabel}>
        {label}
      </Text>
    </View>
  );
}

// This is a fixed-format exported image, not app typography. Scale every spatial
// dimension with its actual canvas width so a small preview and the 1080×1920
// export contain the same complete composition, independent of Dynamic Type.
function scaledStoryStyles(scale: number): typeof baseStyles {
  return Object.fromEntries(
    Object.entries(baseStyles).map(([name, style]) => [
      name,
      Object.fromEntries(
        Object.entries(style).map(([key, value]) => [
          key,
          typeof value === "number" && key !== "flex" && key !== "aspectRatio"
            ? value * scale
            : value,
        ]),
      ),
    ]),
  ) as typeof baseStyles;
}

const baseStyles = StyleSheet.create({
  story: {
    width: "100%",
    aspectRatio: 9 / 16,
    justifyContent: "space-between",
    overflow: "hidden",
    backgroundColor: ZAYMAX_DESIGN.colors.background,
    paddingHorizontal: 28,
    paddingTop: 34,
    paddingBottom: 30,
  },
  orbitLarge: {
    position: "absolute",
    top: 145,
    right: -96,
    width: 260,
    height: 260,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: ZAYMAX_DESIGN.colors.borderStrong,
  },
  orbitSmall: {
    position: "absolute",
    top: 197,
    right: -44,
    width: 156,
    height: 156,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(245, 245, 246, 0.12)",
  },
  eyebrow: {
    ...ZAYMAX_DESIGN.typography.eyebrow,
    color: ZAYMAX_DESIGN.colors.muted,
  },
  title: {
    marginTop: 12,
    maxWidth: "88%",
    color: ZAYMAX_DESIGN.colors.action,
    fontSize: 36,
    fontWeight: "700",
    letterSpacing: -0.6,
    lineHeight: 41,
  },
  durationBlock: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "flex-end",
  },
  duration: {
    maxWidth: "82%",
    color: ZAYMAX_DESIGN.colors.action,
    fontSize: 94,
    fontWeight: "200",
    letterSpacing: -6,
    lineHeight: 102,
  },
  minuteLabel: {
    marginBottom: 17,
    marginLeft: 10,
    color: ZAYMAX_DESIGN.colors.muted,
    fontSize: 11,
    fontWeight: "500",
    letterSpacing: 0.8,
  },
  statsRow: {
    minHeight: 86,
    flexDirection: "row",
    alignItems: "center",
    borderRadius: ZAYMAX_DESIGN.radius.nested,
    borderCurve: "continuous",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: ZAYMAX_DESIGN.colors.border,
    backgroundColor: ZAYMAX_DESIGN.colors.surface,
  },
  metric: {
    flex: 1,
    alignItems: "center",
  },
  cardioSummary: {
    marginTop: 9,
    color: ZAYMAX_DESIGN.colors.muted,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: "500",
    textAlign: "center",
  },
  metricValue: {
    color: ZAYMAX_DESIGN.colors.action,
    fontSize: 28,
    fontWeight: "600",
  },
  metricLabel: {
    marginTop: 3,
    color: ZAYMAX_DESIGN.colors.muted,
    fontSize: 10,
    fontWeight: "500",
    letterSpacing: 0.2,
  },
  divider: {
    width: 1,
    height: 42,
    backgroundColor: ZAYMAX_DESIGN.colors.border,
  },
  bestCard: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: ZAYMAX_DESIGN.radius.round,
    borderCurve: "continuous",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: ZAYMAX_DESIGN.colors.border,
    backgroundColor: ZAYMAX_DESIGN.colors.surfaceSoft,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  bestDot: {
    width: 4,
    height: 4,
    marginRight: 9,
    borderRadius: 999,
    backgroundColor: ZAYMAX_DESIGN.colors.muted,
  },
  bestText: {
    flex: 1,
    minWidth: 0,
    textAlign: "center",
    color: ZAYMAX_DESIGN.colors.action,
    fontSize: 13,
    lineHeight: 17,
    fontWeight: "600",
  },
  skippedText: {
    marginTop: 9,
    color: ZAYMAX_DESIGN.colors.muted,
    fontSize: 10,
    lineHeight: 14,
    fontWeight: "500",
    textAlign: "center",
  },
  wordmark: {
    width: 142,
    height: 24,
    marginTop: 23,
    alignSelf: "center",
  },
});
