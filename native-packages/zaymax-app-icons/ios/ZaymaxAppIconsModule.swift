import ExpoModulesCore
import UIKit

public final class ZaymaxAppIconsModule: Module {
  private let allowedIconNames: Set<String> = [
    "ZaymaxGraphite",
    "ZaymaxChampagne",
    "ZaymaxWordmarkCarbon",
    "ZaymaxWordmarkGold"
  ]
  private var changingIcon = false

  public func definition() -> ModuleDefinition {
    Name("ZaymaxAppIcons")

    AsyncFunction("getState") { () -> [String: Any] in
      self.snapshot()
    }.runOnQueue(.main)

    AsyncFunction("changeIcon") { (nativeName: String?, promise: Promise) in
      if let nativeName = nativeName, !self.allowedIconNames.contains(nativeName) {
        promise.reject("ERR_ICON_UNKNOWN", "This app icon is not part of Zaymax.")
        return
      }
      guard !self.changingIcon else {
        promise.reject("ERR_ICON_BUSY", "Another icon change is still in progress.")
        return
      }
      let state = self.snapshot()
      guard state["available"] as? Bool == true else {
        promise.resolve(state)
        return
      }
      let application = UIApplication.shared
      guard application.applicationState == .active else {
        promise.reject("ERR_ICON_NOT_ACTIVE", "Open Zaymax before changing its icon.")
        return
      }
      guard application.alternateIconName != nativeName else {
        promise.resolve(state)
        return
      }

      self.changingIcon = true
      application.setAlternateIconName(nativeName) { error in
        // UIKit does not guarantee that its completion runs on the main queue.
        DispatchQueue.main.async {
          self.changingIcon = false
          if let error = error {
            promise.reject("ERR_ICON_CHANGE", error.localizedDescription)
            return
          }
          guard UIApplication.shared.alternateIconName == nativeName else {
            promise.reject("ERR_ICON_UNCONFIRMED", "iOS did not confirm the requested app icon.")
            return
          }
          promise.resolve(self.snapshot())
        }
      }
    }.runOnQueue(.main)
  }

  // This state comes from iOS; no launch-time change or separate persistence.
  private func snapshot() -> [String: Any] {
    let application = UIApplication.shared
    let currentIcon: Any = application.alternateIconName.map { $0 as Any } ?? NSNull()
    let iconKey = UIDevice.current.userInterfaceIdiom == .pad ? "CFBundleIcons~ipad" : "CFBundleIcons"
    let icons = (Bundle.main.object(forInfoDictionaryKey: iconKey) as? [String: Any])
      ?? (Bundle.main.object(forInfoDictionaryKey: "CFBundleIcons") as? [String: Any])
    let alternates = icons?["CFBundleAlternateIcons"] as? [String: Any] ?? [:]
    guard allowedIconNames.isSubset(of: Set(alternates.keys)) else {
      return ["available": false, "currentIcon": currentIcon, "reason": "missing-build"]
    }
    guard application.supportsAlternateIcons else {
      return ["available": false, "currentIcon": currentIcon, "reason": "unsupported"]
    }
    return ["available": true, "currentIcon": currentIcon]
  }
}
