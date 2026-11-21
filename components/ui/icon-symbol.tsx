import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import type { SymbolWeight, SymbolViewProps } from "expo-symbols";
import type { ComponentProps } from "react";
import type { OpaqueColorValue, StyleProp, TextStyle } from "react-native";

type IconMapping = Record<
  SymbolViewProps["name"],
  ComponentProps<typeof MaterialIcons>["name"]
>;
type IconSymbolName = keyof typeof MAPPING;

const MAPPING = {
  "house.fill": "home",
  "bell.fill": "notifications-none",
  "plus.circle.fill": "add-circle",
  "gearshape.fill": "settings",
  "chevron.right": "chevron-right",
  "chevron.left": "chevron-left",
  "chevron.up": "keyboard-arrow-up",
  "chevron.down": "keyboard-arrow-down",
  "arrow.up": "keyboard-arrow-up",
  "arrow.down": "keyboard-arrow-down",
  "trash.fill": "delete-outline",
  pencil: "edit",
  "figure.strengthtraining.traditional": "fitness-center",
  calendar: "calendar-today",
  timer: "timer",
  "scalemass.fill": "monitor-weight",
  "checkmark.circle.fill": "check-circle",
  "pause.fill": "pause",
  "play.fill": "play-arrow",
  "arrow.counterclockwise": "refresh",
  "book.closed.fill": "menu-book",
  "lock.fill": "lock",
  "lock.open.fill": "lock-open",
  "note.text": "sticky-note-2",
  "pin.fill": "push-pin",
  "medal.fill": "workspace-premium",
  "dumbbell.fill": "fitness-center",
  plus: "add",
  minus: "remove",
  circle: "radio-button-unchecked",
  "circle.fill": "circle",
  "exclamationmark.triangle.fill": "warning-amber",
  "keyboard.chevron.compact.down": "keyboard-arrow-down",
  "shoeprints.fill": "directions-walk",
  "heart.fill": "favorite",
  "moon.zzz.fill": "bedtime",
  "waveform.path.ecg": "monitor-heart",
  "lungs.fill": "air",
  "flame.fill": "local-fire-department",
  "figure.run": "directions-run",
  "square.and.arrow.up": "ios-share",
  "doc.on.doc": "content-copy",
  "square.grid.2x2": "grid-view",
  xmark: "close",
  ellipsis: "more-horiz",
  "chart.bar.fill": "bar-chart",
} as const satisfies Partial<IconMapping>;

export function IconSymbol({
  name,
  size = 24,
  color,
  style,
}: {
  name: IconSymbolName;
  size?: number;
  color: string | OpaqueColorValue;
  style?: StyleProp<TextStyle>;
  weight?: SymbolWeight;
}) {
  return (
    <MaterialIcons
      color={color}
      size={size}
      name={MAPPING[name]}
      style={[{ textAlign: "center", includeFontPadding: false }, style]}
    />
  );
}
