// Keep this file byte-identical in:
//   targets/ZaymaxNoteWidget/ZaymaxWorkoutActivityAttributes.swift
//   native-packages/zaymax-widget-bridge/ios/ZaymaxWorkoutActivityAttributes.swift
// ActivityKit matches the app's activity with the widget's ActivityConfiguration
// by this type's name and Codable shape. tests/workout-live-activity.test.ts
// fails if the two copies drift.

#if canImport(ActivityKit)
import ActivityKit
import Foundation

@available(iOS 16.1, *)
struct ZaymaxWorkoutActivityAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        var exerciseName: String
        var exerciseKind: String?
        /// 1-based number of the focused set.
        var setNumber: Int
        var setCount: Int
        /// 1-based number of the focused exercise.
        var exerciseNumber: Int
        var exerciseCount: Int
        /// Running rest countdown. nil when no rest timer is running.
        var restStartedAt: Date?
        var restEndsAt: Date?
        /// Seconds left on a paused rest timer (only used when restEndsAt is nil).
        var restPausedSeconds: Int?
    }

    var sessionId: String
    var workoutId: String
    var workoutName: String
    var startedAt: Date
    /// App-language labels. Empty strings fall back to the widget's Localizable.strings.
    var setLabel: String
    var restLabel: String
    var restDoneLabel: String
    var pausedLabel: String
}
#endif
