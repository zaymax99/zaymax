import { View } from "react-native";
import Svg, { Circle, Polyline } from "react-native-svg";

import { ZAYMAX_DESIGN } from "@/constants/zaymax-design";
import {
  describeExerciseTrend,
  sparklinePoints,
} from "@/lib/exercise-progress";
import { displayWeight, type WeightUnit } from "@/lib/workouts";

const PADDING = 4;

/**
 * Tiny gold curve of an exercise's working weight (oldest to newest).
 * Renders nothing without data and a single dot for one session. The curve
 * itself is decorative for screen readers; the container carries the trend
 * as its accessibility label.
 */
export function ExerciseSparkline({
  values,
  accessibilityLabel,
  width = 64,
  height = 26,
  testID,
}: {
  values: readonly number[];
  accessibilityLabel: string;
  width?: number;
  height?: number;
  testID?: string;
}) {
  if (!values.length) return null;
  const points = sparklinePoints(values, { width, height, padding: PADDING });
  const last = points[points.length - 1];
  const color = ZAYMAX_DESIGN.colors.accent;
  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      style={{ width, height }}
    >
      <Svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
      >
        {points.length > 1 ? (
          <Polyline
            points={points.map(({ x, y }) => `${x},${y}`).join(" ")}
            fill="none"
            stroke={color}
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ) : null}
        <Circle
          cx={last.x}
          cy={last.y}
          r={points.length > 1 ? 2.75 : 3}
          fill={color}
        />
      </Svg>
    </View>
  );
}

type Translate = (german: string, english: string, polish?: string) => string;

/**
 * Spoken/visible summary of a weight series, e.g. "Von 40 kg auf 50 kg".
 * Returns undefined when there is no weighted session yet.
 */
export function exerciseTrendLabel(
  values: readonly number[],
  unit: WeightUnit,
  t: Translate,
  decimalComma = false,
): string | undefined {
  const trend = describeExerciseTrend(values);
  if (!trend) return undefined;
  const last = displayWeight(trend.lastKg, unit, decimalComma);
  if (values.length === 1) {
    return t(
      `Arbeitsgewicht ${last}`,
      `Working weight ${last}`,
      `Ciężar roboczy ${last}`,
    );
  }
  if (trend.direction === "flat") {
    return t(`Konstant bei ${last}`, `Steady at ${last}`, `Bez zmian: ${last}`);
  }
  const first = displayWeight(trend.firstKg, unit, decimalComma);
  return t(
    `Von ${first} auf ${last}`,
    `From ${first} to ${last}`,
    `Z ${first} na ${last}`,
  );
}
