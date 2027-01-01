import type { ExpoConfig } from "expo/config";

const bundleIdentifier = "com.app.zaymax";
const appGroupIdentifier = `group.${bundleIdentifier}`;

const config: ExpoConfig = {
  name: "Zaymax",
  slug: "zaymax",
  version: "1.0.4",
  orientation: "portrait",
  icon: "./assets/images/icon.png",
  scheme: "zaymax",
  userInterfaceStyle: "dark",
  newArchEnabled: true,
  extra: {
    eas: {
      projectId: "17b1c7dc-33b7-435b-b21b-23c873a5bcfe",
    },
  },
  ios: {
    supportsTablet: false,
    bundleIdentifier,
    appleTeamId: "5VY3JKR7A2",
    entitlements: {
      "com.apple.security.application-groups": [appGroupIdentifier],
    },
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false,
      // Workout Live Activity (rendered by the ZaymaxNoteWidget extension).
      NSSupportsLiveActivities: true,
      NSAppTransportSecurity: {
        NSAllowsArbitraryLoads: false,
        NSAllowsLocalNetworking: true,
      },
    },
    privacyManifests: {
      NSPrivacyAccessedAPITypes: [
        {
          NSPrivacyAccessedAPIType: "NSPrivacyAccessedAPICategoryUserDefaults",
          NSPrivacyAccessedAPITypeReasons: ["1C8F.1"],
        },
      ],
      NSPrivacyCollectedDataTypes: [],
      NSPrivacyTracking: false,
      NSPrivacyTrackingDomains: [],
    },
  },
  android: {
    adaptiveIcon: {
      backgroundColor: "#111214",
      foregroundImage: "./assets/images/android-icon-foreground.png",
      backgroundImage: "./assets/images/android-icon-background.png",
      monochromeImage: "./assets/images/android-icon-monochrome.png",
    },
    edgeToEdgeEnabled: true,
    predictiveBackGestureEnabled: false,
    package: bundleIdentifier,
  },
  web: {
    bundler: "metro",
    output: "static",
    favicon: "./assets/images/favicon.png",
  },
  plugins: [
    "expo-router",
    ["expo-audio", { microphonePermission: false, recordAudioAndroid: false }],
    [
      "expo-notifications",
      {
        sounds: [
          "./assets/sounds/silk-rest-complete.wav",
          "./assets/sounds/bloom-rest-complete.wav",
          "./assets/sounds/glass-rest-complete.wav",
        ],
      },
    ],
    "./plugins/with-alternate-app-icons",
    "@bacons/apple-targets",
    [
      "expo-splash-screen",
      {
        image: "./assets/images/splash-icon.png",
        imageWidth: 200,
        resizeMode: "contain",
        backgroundColor: "#111214",
      },
    ],
    [
      "expo-build-properties",
      {
        android: {
          buildArchs: ["armeabi-v7a", "arm64-v8a"],
          minSdkVersion: 24,
        },
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
};

export default config;
