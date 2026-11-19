import type { ImageSourcePropType } from "react-native";
import catalog from "@/assets/app-icons/catalog.json";

export type AppIconOption = {
  id: string;
  nativeName: string | null;
  title: readonly [string, string, string];
  source: ImageSourcePropType;
};

const previews = {
  graphite: require("../assets/app-icons/graphite.png"),
  champagne: require("../assets/app-icons/champagne.png"),
  "wordmark-carbon": require("../assets/app-icons/wordmark-carbon.png"),
  "wordmark-gold": require("../assets/app-icons/wordmark-gold.png"),
};
const titles: Record<string, AppIconOption["title"]> = {
  graphite: ["Graphit", "Graphite", "Grafit"],
  champagne: ["Champagner", "Champagne", "Szampańskie złoto"],
  "wordmark-carbon": ["Carbon Schrift", "Carbon Wordmark", "Napis Carbon"],
  "wordmark-gold": ["Gold Schrift", "Gold Wordmark", "Złoty napis"],
};

export const APP_ICON_OPTIONS: readonly AppIconOption[] = [
  {
    id: "default",
    nativeName: null,
    title: ["Original", "Original", "Oryginał"],
    source: require("../assets/images/icon.png"),
  },
  ...catalog.alternates.map((item) => ({
    id: item.id,
    nativeName: item.nativeName,
    title: titles[item.id],
    source: previews[item.id as keyof typeof previews],
  })),
];
