/** @type {import('@bacons/apple-targets/app.plugin').ConfigFunction} */
module.exports = (config) => ({
  type: "watch",
  name: "ZaymaxWatch",
  displayName: "Zaymax",
  deploymentTarget: "10.0",
  bundleIdentifier: ".watchkitapp",
  frameworks: ["SwiftUI", "WatchConnectivity"],
  icon: "../../assets/images/icon.png",
  entitlements: {
    "com.apple.security.application-groups":
      config.ios.entitlements["com.apple.security.application-groups"],
  },
});
