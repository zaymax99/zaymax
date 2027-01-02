import SwiftUI
import WatchConnectivity

private let watchGold = Color(red: 232 / 255, green: 196 / 255, blue: 108 / 255)
private let watchInk = Color(red: 17 / 255, green: 18 / 255, blue: 20 / 255)

struct WatchWorkoutSnapshot: Equatable {
    var active: Bool
    var workoutName: String
    var exerciseName: String
    var setNumber: Int
    var setCount: Int
    var exerciseNumber: Int
    var exerciseCount: Int
    var startedAt: Date?
    var restEndsAt: Date?
    var restPausedSeconds: Int?
    var setLabel: String
    var restLabel: String
    var restDoneLabel: String

    static let idle = WatchWorkoutSnapshot(
        active: false,
        workoutName: "",
        exerciseName: "",
        setNumber: 1,
        setCount: 1,
        exerciseNumber: 1,
        exerciseCount: 1,
        startedAt: nil,
        restEndsAt: nil,
        restPausedSeconds: nil,
        setLabel: "",
        restLabel: "",
        restDoneLabel: ""
    )

    static func decode(_ raw: [String: Any]) -> WatchWorkoutSnapshot {
        func text(_ key: String) -> String {
            (raw[key] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        }
        func int(_ key: String, fallback: Int) -> Int {
            if let value = raw[key] as? Int { return max(1, value) }
            if let value = raw[key] as? Double { return max(1, Int(value.rounded())) }
            return fallback
        }
        func dateMs(_ key: String) -> Date? {
            let value: Double?
            if let number = raw[key] as? Double {
                value = number
            } else if let number = raw[key] as? Int {
                value = Double(number)
            } else {
                value = nil
            }
            guard let value, value > 0 else { return nil }
            return Date(timeIntervalSince1970: value / 1000)
        }
        let paused: Int?
        if let value = raw["restPausedSeconds"] as? Int, value > 0 {
            paused = value
        } else if let value = raw["restPausedSeconds"] as? Double, value > 0 {
            paused = Int(value.rounded())
        } else {
            paused = nil
        }
        return WatchWorkoutSnapshot(
            active: raw["active"] as? Bool ?? false,
            workoutName: text("workoutName"),
            exerciseName: text("exerciseName"),
            setNumber: int("setNumber", fallback: 1),
            setCount: int("setCount", fallback: 1),
            exerciseNumber: int("exerciseNumber", fallback: 1),
            exerciseCount: int("exerciseCount", fallback: 1),
            startedAt: dateMs("startedAtMs"),
            restEndsAt: dateMs("restEndsAtMs"),
            restPausedSeconds: paused,
            setLabel: text("setLabel"),
            restLabel: text("restLabel"),
            restDoneLabel: text("restDoneLabel")
        )
    }
}

final class WorkoutWatchSession: NSObject, ObservableObject, WCSessionDelegate {
    @Published var snapshot = WatchWorkoutSnapshot.idle

    override init() {
        super.init()
        guard WCSession.isSupported() else { return }
        let session = WCSession.default
        session.delegate = self
        session.activate()
        apply(session.receivedApplicationContext)
    }

    private func apply(_ raw: [String: Any]) {
        guard !raw.isEmpty else { return }
        DispatchQueue.main.async {
            self.snapshot = WatchWorkoutSnapshot.decode(raw)
        }
    }

    func session(
        _ session: WCSession,
        activationDidCompleteWith activationState: WCSessionActivationState,
        error: Error?
    ) {
        apply(session.receivedApplicationContext)
    }

    func session(_ session: WCSession, didReceiveApplicationContext applicationContext: [String: Any]) {
        apply(applicationContext)
    }

    func session(_ session: WCSession, didReceiveMessage message: [String: Any]) {
        apply(message)
    }
}

private func localized(_ override: String, _ key: String) -> String {
    override.isEmpty ? NSLocalizedString(key, comment: "Watch workout label") : override
}

private func formatSeconds(_ seconds: Int) -> String {
    String(format: "%d:%02d", seconds / 60, seconds % 60)
}

struct WorkoutWatchView: View {
    @ObservedObject var session: WorkoutWatchSession
    @Environment(\.isLuminanceReduced) private var luminanceReduced

    var body: some View {
        let snapshot = session.snapshot
        ZStack {
            watchInk.ignoresSafeArea()
            if snapshot.active {
                activeBody(snapshot)
            } else {
                idleBody
            }
        }
    }

    private var idleBody: some View {
        VStack(spacing: 8) {
            Text("ZAYMAX")
                .font(.system(size: 13, weight: .bold, design: .rounded))
                .foregroundColor(watchGold)
            Text(NSLocalizedString("watch.idle", comment: "No workout is running"))
                .font(.system(size: 15, weight: .medium, design: .rounded))
                .foregroundColor(.white)
                .multilineTextAlignment(.center)
        }
        .padding(.horizontal, 8)
    }

    private func activeBody(_ snapshot: WatchWorkoutSnapshot) -> some View {
        VStack(alignment: .leading, spacing: luminanceReduced ? 4 : 6) {
            Text(snapshot.workoutName.isEmpty ? "ZAYMAX" : snapshot.workoutName)
                .font(.system(size: 12, weight: .semibold, design: .rounded))
                .foregroundColor(luminanceReduced ? .white : Color.white.opacity(0.7))
                .lineLimit(1)
            Text(snapshot.exerciseName)
                .font(.system(size: 18, weight: .semibold, design: .rounded))
                .foregroundColor(.white)
                .lineLimit(2)
                .minimumScaleFactor(0.75)
            Text(setLine(snapshot))
                .font(.system(size: 13, weight: .medium, design: .rounded))
                .foregroundColor(watchGold)
                .lineLimit(1)
            clock(snapshot)
                .font(.system(size: luminanceReduced ? 22 : 26, weight: .semibold, design: .rounded))
                .monospacedDigit()
                .foregroundColor(restIsActive(snapshot) ? watchGold : .white)
            if !luminanceReduced {
                Text("\(snapshot.exerciseNumber)/\(snapshot.exerciseCount)")
                    .font(.system(size: 12, weight: .medium, design: .rounded))
                    .foregroundColor(Color.white.opacity(0.7))
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .padding(.horizontal, 6)
    }

    private func setLine(_ snapshot: WatchWorkoutSnapshot) -> String {
        let label = localized(snapshot.setLabel, "activity.set")
        return "\(label) \(snapshot.setNumber)/\(snapshot.setCount)"
    }

    private func restIsActive(_ snapshot: WatchWorkoutSnapshot) -> Bool {
        if let end = snapshot.restEndsAt, end > Date() { return true }
        return (snapshot.restPausedSeconds ?? 0) > 0
    }

    @ViewBuilder
    private func clock(_ snapshot: WatchWorkoutSnapshot) -> some View {
        if let end = snapshot.restEndsAt, end > Date() {
            Text(timerInterval: Date()...end, countsDown: true)
        } else if let paused = snapshot.restPausedSeconds, paused > 0 {
            Text(formatSeconds(paused))
        } else if snapshot.restEndsAt != nil {
            Text(localized(snapshot.restDoneLabel, "activity.rest.done"))
        } else if let started = snapshot.startedAt {
            Text(started, style: .timer)
        } else {
            Text("0:00")
        }
    }
}

@main
struct ZaymaxWatchApp: App {
    @StateObject private var session = WorkoutWatchSession()

    var body: some Scene {
        WindowGroup {
            WorkoutWatchView(session: session)
        }
    }
}
