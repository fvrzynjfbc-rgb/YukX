import { Platform } from "react-native";

/** Kartalar uchun yumshoq soya (iOS/Android) */
export const cardShadow = Platform.select({
  ios: {
    shadowColor: "#0c4a43",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
  },
  android: { elevation: 4 },
  default: {},
});

export const cardShadowSoft = Platform.select({
  ios: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
  },
  android: { elevation: 2 },
  default: {},
});
