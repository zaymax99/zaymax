import ActivityKit
import SwiftUI
import WidgetKit

private let activityGold = Color(red: 232 / 255, green: 196 / 255, blue: 108 / 255) // #E8C46C
private let activityInk = Color(red: 17 / 255, green: 18 / 255, blue: 20 / 255) // #111214
private let activityMuted = Color.white.opacity(0.62)

private func localizedLabel(_ override: String, _ key: String) -> String {
    let trimmed = override.trimmingCharacters(in: .whitespacesAndNewlines)
    return trimmed.isEmpty ? NSLocalizedString(key, comment: "Workout Live Activity label") : trimmed
}

@available(iOS 16.1, *)
private struct WorkoutActivityModel {
    let attributes: ZaymaxWorkoutActivityAttributes
    let state: ZaymaxWorkoutActivityAttributes.ContentState
    let isStale: Bool

    var setText: String {
        if state.exerciseKind == "cardio" { return "Cardio" }
        let label = localizedLabel(attributes.setLabel, "activity.set")
        return "\(label) \(max(1, state.setNumber))/\(max(1, state.setCount))"
    }

    var restLabel: String { localizedLabel(attributes.restLabel, "activity.rest") }
    var restDoneLabel: String { localizedLabel(attributes.restDoneLabel, "activity.rest.done") }
    var pausedLabel: String { localizedLabel(attributes.pausedLabel, "activity.paused") }

    /// Running rest interval, or nil when no countdown should be shown.
    var restInterval: ClosedRange<Date>? {
        guard let end = state.restEndsAt, !isStale, end > Date() else { return nil }
        let start = min(state.restStartedAt ?? Date(), end)
        return start...end
    }

    var restIsOver: Bool {
        guard let end = state.restEndsAt else { return false }
        return isStale || end <= Date()
    }

    var pausedSeconds: Int? {
        guard state.restEndsAt == nil, let seconds = state.restPausedSeconds, seconds > 0 else {
            return nil
        }
        return seconds
    }

    var deepLink: URL? {
        let encoded = attributes.workoutId.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed)
            ?? attributes.workoutId
        return URL(string: "zaymax://workout/active/\(encoded)")
    }
}

private func formatSeconds(_ seconds: Int) -> String {
    String(format: "%d:%02d", seconds / 60, seconds % 60)
}

/// The large time readout: rest countdown, paused rest, "rest done", or workout clock.
@available(iOS 16.1, *)
private struct WorkoutActivityClock: View {
    let model: WorkoutActivityModel
    let size: CGFloat

    var body: some View {
        Group {
            if let interval = model.restInterval {
                Text(timerInterval: interval, countsDown: true)
                    .foregroundColor(activityGold)
            } else if let paused = model.pausedSeconds {
                Text(formatSeconds(paused))
                    .foregroundColor(activityMuted)
            } else if model.restIsOver {
                Text(model.restDoneLabel)
                    .foregroundColor(activityGold)
                    .minimumScaleFactor(0.5)
            } else {
                Text(model.attributes.startedAt, style: .timer)
                    .foregroundColor(.white)
            }
        }
        .font(.system(size: size, weight: .semibold, design: .rounded))
        .monospacedDigit()
        .lineLimit(1)
    }
}

@available(iOS 16.1, *)
private struct WorkoutActivityStatusLine: View {
    let model: WorkoutActivityModel

    var body: some View {
        if model.restInterval != nil {
            Text(model.restLabel)
        } else if model.pausedSeconds != nil {
            Text("\(model.restLabel) · \(model.pausedLabel)")
        } else {
            Text(model.attributes.workoutName)
        }
    }
}

@available(iOS 16.1, *)
private struct WorkoutLockScreenView: View {
    let model: WorkoutActivityModel

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .center, spacing: 12) {
                VStack(alignment: .leading, spacing: 4) {
                    WorkoutActivityStatusLine(model: model)
                        .font(.system(size: 12, weight: .semibold, design: .rounded))
                        .foregroundColor(activityMuted)
                        .lineLimit(1)
                    Text(model.state.exerciseName)
                        .font(.system(size: 17, weight: .semibold, design: .rounded))
                        .foregroundColor(.white)
                        .lineLimit(1)
                        .minimumScaleFactor(0.75)
                    Text(model.setText)
                        .font(.system(size: 14, weight: .medium, design: .rounded))
                        .foregroundColor(activityGold)
                        .lineLimit(1)
                }
                Spacer(minLength: 8)
                WorkoutActivityClock(model: model, size: 40)
                    .multilineTextAlignment(.trailing)
                    .frame(maxWidth: 150, alignment: .trailing)
            }
            if let interval = model.restInterval {
                ProgressView(timerInterval: interval, countsDown: true) {
                    EmptyView()
                } currentValueLabel: {
                    EmptyView()
                }
                .progressViewStyle(.linear)
                .tint(activityGold)
            }
        }
        .padding(.horizontal, 18)
        .padding(.vertical, 16)
        .accessibilityElement(children: .combine)
    }
}

@available(iOS 16.1, *)
private func makeModel(
    _ context: ActivityViewContext<ZaymaxWorkoutActivityAttributes>
) -> WorkoutActivityModel {
    var stale = false
    if #available(iOS 16.2, *) {
        stale = context.isStale
    }
    return WorkoutActivityModel(attributes: context.attributes, state: context.state, isStale: stale)
}

@available(iOS 16.1, *)
struct ZaymaxWorkoutLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: ZaymaxWorkoutActivityAttributes.self) { context in
            let model = makeModel(context)
            WorkoutLockScreenView(model: model)
                .activityBackgroundTint(activityInk.opacity(0.94))
                .activitySystemActionForegroundColor(activityGold)
                .widgetURL(model.deepLink)
        } dynamicIsland: { context in
            let model = makeModel(context)
            return DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    VStack(alignment: .leading, spacing: 3) {
                        Text(model.state.exerciseName)
                            .font(.system(size: 15, weight: .semibold, design: .rounded))
                            .foregroundColor(.white)
                            .lineLimit(1)
                            .minimumScaleFactor(0.75)
                        Text(model.setText)
                            .font(.system(size: 13, weight: .medium, design: .rounded))
                            .foregroundColor(activityGold)
                            .lineLimit(1)
                    }
                    .padding(.leading, 4)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    WorkoutActivityClock(model: model, size: 28)
                        .multilineTextAlignment(.trailing)
                        .frame(maxWidth: 110, alignment: .trailing)
                        .padding(.trailing, 4)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    if let interval = model.restInterval {
                        ProgressView(timerInterval: interval, countsDown: true) {
                            EmptyView()
                        } currentValueLabel: {
                            EmptyView()
                        }
                        .progressViewStyle(.linear)
                        .tint(activityGold)
                        .padding(.horizontal, 4)
                    }
                }
            } compactLeading: {
                Image(systemName: "dumbbell.fill")
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundColor(activityGold)
            } compactTrailing: {
                WorkoutActivityClock(model: model, size: 14)
                    .multilineTextAlignment(.trailing)
                    .frame(maxWidth: 52)
            } minimal: {
                if let interval = model.restInterval {
                    Text(timerInterval: interval, countsDown: true)
                        .font(.system(size: 12, weight: .semibold, design: .rounded))
                        .monospacedDigit()
                        .multilineTextAlignment(.center)
                        .foregroundColor(activityGold)
                        .frame(maxWidth: 36)
                } else {
                    Image(systemName: "dumbbell.fill")
                        .font(.system(size: 12, weight: .semibold))
                        .foregroundColor(activityGold)
                }
            }
            .widgetURL(model.deepLink)
            .keylineTint(activityGold)
        }
    }
}
