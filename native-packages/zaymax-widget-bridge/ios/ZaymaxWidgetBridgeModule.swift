import ExpoModulesCore
import Foundation
import WidgetKit
#if canImport(WatchConnectivity)
import WatchConnectivity
#endif
#if canImport(ActivityKit)
import ActivityKit
#endif

public final class ZaymaxWidgetBridgeModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ZaymaxWidgetBridge")

    Function("setString") {
      (key: String, value: String, suiteName: String) -> Bool in
      guard let defaults = UserDefaults(suiteName: suiteName) else {
        return false
      }

      defaults.set(value, forKey: key)
      return defaults.string(forKey: key) == value
    }

    Function("getString") {
      (key: String, suiteName: String) -> String? in
      UserDefaults(suiteName: suiteName)?.string(forKey: key)
    }

    Function("reloadWidget") { (kind: String) in
      WidgetCenter.shared.reloadTimelines(ofKind: kind)
    }

    // MARK: Apple Watch workout mirror (WatchConnectivity)

    Function("updateWatchWorkout") { (payloadJson: String) in
      ZaymaxWatchWorkoutBridge.shared.send(payloadJson)
    }

    Function("endWatchWorkout") {
      ZaymaxWatchWorkoutBridge.shared.send(nil)
    }

    // MARK: Workout Live Activity (ActivityKit, iOS 16.2+)

    Function("areWorkoutActivitiesEnabled") { () -> Bool in
      #if canImport(ActivityKit)
      if #available(iOS 16.2, *) {
        return ActivityAuthorizationInfo().areActivitiesEnabled
      }
      #endif
      return false
    }

    /// Starts (or adopts the already running) activity for payload.sessionId.
    /// Resolves "started" | "updated" | "disabled" | "unsupported".
    AsyncFunction("startWorkoutActivity") { (payloadJson: String) async throws -> String in
      #if canImport(ActivityKit)
      if #available(iOS 16.2, *) {
        let payload = try ZaymaxWorkoutActivityPayload.decodeStart(payloadJson)
        return try await ZaymaxWorkoutActivityController.start(payload)
      }
      #endif
      return "unsupported"
    }

    /// Resolves "updated" | "missing" | "unsupported".
    AsyncFunction("updateWorkoutActivity") {
      (sessionId: String, stateJson: String) async throws -> String in
      #if canImport(ActivityKit)
      if #available(iOS 16.2, *) {
        let state = try ZaymaxWorkoutActivityPayload.decodeState(stateJson)
        return await ZaymaxWorkoutActivityController.update(sessionId: sessionId, state: state)
      }
      #endif
      return "unsupported"
    }

    /// Ends the session's activity, or every workout activity when sessionId is nil.
    /// Resolves the number of activities ended (0 when unsupported).
    AsyncFunction("endWorkoutActivity") { (sessionId: String?) async -> Int in
      #if canImport(ActivityKit)
      if #available(iOS 16.2, *) {
        return await ZaymaxWorkoutActivityController.end(sessionId: sessionId)
      }
      #endif
      return 0
    }
  }
}

#if canImport(ActivityKit)

private struct ZaymaxWorkoutActivityStatePayload: Decodable {
  let exerciseName: String
  let exerciseKind: String?
  let setNumber: Int
  let setCount: Int
  let exerciseNumber: Int
  let exerciseCount: Int
  let restStartedAtMs: Double?
  let restEndsAtMs: Double?
  let restPausedSeconds: Int?
}

private struct ZaymaxWorkoutActivityLabelsPayload: Decodable {
  let set: String?
  let rest: String?
  let restDone: String?
  let paused: String?
}

private struct ZaymaxWorkoutActivityStartPayload: Decodable {
  let sessionId: String
  let workoutId: String
  let workoutName: String
  let startedAtMs: Double
  let labels: ZaymaxWorkoutActivityLabelsPayload?
  let state: ZaymaxWorkoutActivityStatePayload
}

private func dateFromMs(_ value: Double?) -> Date? {
  guard let value, value.isFinite, value > 0 else { return nil }
  return Date(timeIntervalSince1970: value / 1000)
}

@available(iOS 16.2, *)
private enum ZaymaxWorkoutActivityPayload {
  struct Start {
    let attributes: ZaymaxWorkoutActivityAttributes
    let state: ZaymaxWorkoutActivityAttributes.ContentState
  }

  static func decodeStart(_ json: String) throws -> Start {
    let raw = try JSONDecoder().decode(
      ZaymaxWorkoutActivityStartPayload.self,
      from: Data(json.utf8)
    )
    let attributes = ZaymaxWorkoutActivityAttributes(
      sessionId: raw.sessionId,
      workoutId: raw.workoutId,
      workoutName: raw.workoutName,
      startedAt: dateFromMs(raw.startedAtMs) ?? Date(),
      setLabel: raw.labels?.set ?? "",
      restLabel: raw.labels?.rest ?? "",
      restDoneLabel: raw.labels?.restDone ?? "",
      pausedLabel: raw.labels?.paused ?? ""
    )
    return Start(attributes: attributes, state: contentState(raw.state))
  }

  static func decodeState(_ json: String) throws -> ZaymaxWorkoutActivityAttributes.ContentState {
    contentState(
      try JSONDecoder().decode(ZaymaxWorkoutActivityStatePayload.self, from: Data(json.utf8))
    )
  }

  private static func contentState(
    _ raw: ZaymaxWorkoutActivityStatePayload
  ) -> ZaymaxWorkoutActivityAttributes.ContentState {
    ZaymaxWorkoutActivityAttributes.ContentState(
      exerciseName: raw.exerciseName,
      exerciseKind: raw.exerciseKind,
      setNumber: raw.setNumber,
      setCount: raw.setCount,
      exerciseNumber: raw.exerciseNumber,
      exerciseCount: raw.exerciseCount,
      restStartedAt: dateFromMs(raw.restStartedAtMs),
      restEndsAt: dateFromMs(raw.restEndsAtMs),
      restPausedSeconds: raw.restPausedSeconds
    )
  }
}

@available(iOS 16.2, *)
private enum ZaymaxWorkoutActivityController {
  typealias WorkoutActivity = Activity<ZaymaxWorkoutActivityAttributes>

  /// A running rest timer marks the content stale when it ends, so the
  /// widget can switch from the countdown to "rest done" without the app.
  static func content(
    _ state: ZaymaxWorkoutActivityAttributes.ContentState
  ) -> ActivityContent<ZaymaxWorkoutActivityAttributes.ContentState> {
    var staleDate: Date? = nil
    if let end = state.restEndsAt, end > Date() {
      staleDate = end
    }
    return ActivityContent(state: state, staleDate: staleDate)
  }

  private static func isLive(_ activity: WorkoutActivity) -> Bool {
    activity.activityState == .active || activity.activityState == .stale
  }

  static func start(_ payload: ZaymaxWorkoutActivityPayload.Start) async throws -> String {
    let next = content(payload.state)
    var adopted: WorkoutActivity? = nil
    for activity in WorkoutActivity.activities {
      if adopted == nil && isLive(activity)
        && activity.attributes.sessionId == payload.attributes.sessionId
      {
        adopted = activity
      } else {
        // Only one workout can run; drop leftovers from killed/abandoned sessions.
        await activity.end(nil, dismissalPolicy: .immediate)
      }
    }
    if let adopted {
      await adopted.update(next)
      return "updated"
    }
    guard ActivityAuthorizationInfo().areActivitiesEnabled else { return "disabled" }
    _ = try WorkoutActivity.request(
      attributes: payload.attributes,
      content: next,
      pushType: nil
    )
    return "started"
  }

  static func update(
    sessionId: String,
    state: ZaymaxWorkoutActivityAttributes.ContentState
  ) async -> String {
    let matches = WorkoutActivity.activities.filter {
      isLive($0) && $0.attributes.sessionId == sessionId
    }
    guard !matches.isEmpty else { return "missing" }
    let next = content(state)
    for activity in matches {
      await activity.update(next)
    }
    return "updated"
  }

  static func end(sessionId: String?) async -> Int {
    var count = 0
    for activity in WorkoutActivity.activities
    where sessionId == nil || activity.attributes.sessionId == sessionId {
      await activity.end(nil, dismissalPolicy: .immediate)
      count += 1
    }
    return count
  }
}

#endif

#if canImport(WatchConnectivity)
private final class ZaymaxWatchWorkoutBridge: NSObject, WCSessionDelegate {
  static let shared = ZaymaxWatchWorkoutBridge()
  private var pending: [String: Any] = ["active": false]

  private override init() {
    super.init()
    activate()
  }

  private func activate() {
    guard WCSession.isSupported() else { return }
    let session = WCSession.default
    if session.delegate == nil {
      session.delegate = self
    }
    if session.activationState != .activated {
      session.activate()
    }
  }

  func send(_ payloadJson: String?) {
    activate()
    if let payloadJson,
      let data = payloadJson.data(using: .utf8),
      let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
    {
      pending = object
    } else {
      pending = ["active": false]
    }
    guard WCSession.isSupported() else { return }
    let session = WCSession.default
    guard session.activationState == .activated else { return }
    try? session.updateApplicationContext(pending)
    if session.isReachable {
      session.sendMessage(pending, replyHandler: nil, errorHandler: nil)
    }
  }

  func session(
    _ session: WCSession,
    activationDidCompleteWith activationState: WCSessionActivationState,
    error: Error?
  ) {
    if activationState == .activated {
      try? session.updateApplicationContext(pending)
    }
  }

  func sessionDidBecomeInactive(_ session: WCSession) {}

  func sessionDidDeactivate(_ session: WCSession) {
    session.activate()
  }
}
#else
private enum ZaymaxWatchWorkoutBridge {
  static let shared = ZaymaxWatchWorkoutBridgeFallback()
}

private struct ZaymaxWatchWorkoutBridgeFallback {
  func send(_ payloadJson: String?) {}
}
#endif
