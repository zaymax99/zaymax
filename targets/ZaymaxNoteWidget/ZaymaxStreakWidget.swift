import SwiftUI
import WidgetKit

// Training streak widget. The app writes a JSON snapshot (lib/streak-widget.ts)
// into the shared App Group; this provider rolls it over at local midnight so
// "today" and a broken streak are correct even before the app is opened again.

private let streakAppGroupIdentifier = "group.com.app.zaymax"
private let streakPayloadKey = "zaymax.widget.training-streak"

private let streakBackground = Color(red: 17 / 255, green: 18 / 255, blue: 20 / 255) // #111214
private let streakForeground = Color(red: 242 / 255, green: 243 / 255, blue: 244 / 255) // #F2F3F4
private let streakMuted = Color(red: 141 / 255, green: 144 / 255, blue: 150 / 255) // #8D9096
private let streakGold = Color(red: 232 / 255, green: 196 / 255, blue: 108 / 255) // #E8C46C

// MARK: Payload

private struct StreakPayloadDay: Decodable {
    let planned: Bool
    let done: Bool
}

private struct StreakPayloadLabels: Decodable {
    let done: String?
    let pending: String?
    let rest: String?
    let streak: String?
    let best: String?
    let setup: String?
    let weekdays: [String]?
}

private struct StreakPayload: Decodable {
    let today: String
    let hasPlan: Bool?
    let currentStreak: Int
    let bestStreak: Int
    let todayPlanned: Bool?
    let todayDone: Bool
    let weekDays: [StreakPayloadDay]
    let labels: StreakPayloadLabels?
}

private func resolvedStreakLabel(_ override: String?, _ key: String) -> String {
    let trimmed = override?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
    return trimmed.isEmpty ? NSLocalizedString(key, comment: "Training streak widget label") : trimmed
}

// MARK: Model

struct ZaymaxStreakDay {
    let planned: Bool
    let done: Bool
    let isToday: Bool
}

struct ZaymaxStreakEntry: TimelineEntry {
    enum Content {
        /// No snapshot written yet (app not opened since install/update).
        case missing
        /// Snapshot exists but no training days are chosen.
        case noPlan
        case streak
    }

    let date: Date
    let content: Content
    let currentStreak: Int
    let bestStreak: Int
    let todayPlanned: Bool
    let todayDone: Bool
    let days: [ZaymaxStreakDay]
    let doneLabel: String
    let pendingLabel: String
    let restLabel: String
    let streakLabel: String
    let bestLabel: String
    let setupLabel: String
    let emptyLabel: String
    let weekdayLabels: [String]

    var statusLabel: String {
        todayDone ? doneLabel : (todayPlanned ? pendingLabel : restLabel)
    }
}

private enum StreakCalendar {
    static var calendar: Calendar {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = .current
        return calendar
    }

    /// Parses the app's local YYYY-MM-DD day key.
    static func day(_ key: String) -> Date? {
        let parts = key.split(separator: "-").compactMap { Int($0) }
        guard parts.count == 3 else { return nil }
        return calendar.date(from: DateComponents(year: parts[0], month: parts[1], day: parts[2]))
    }

    /// Monday = 0 … Sunday = 6.
    static func mondayIndex(_ date: Date) -> Int {
        (calendar.component(.weekday, from: date) + 5) % 7
    }

    static func weekStart(_ date: Date) -> Date {
        let start = calendar.startOfDay(for: date)
        return calendar.date(byAdding: .day, value: -mondayIndex(start), to: start) ?? start
    }
}

private func defaultWeekdayLabels() -> [String] {
    let key = NSLocalizedString("streak.weekdays", comment: "Seven one-letter weekday labels, Monday first, comma separated")
    let letters = key.split(separator: ",").map { $0.trimmingCharacters(in: .whitespaces) }
    return letters.count == 7 ? letters : ["M", "T", "W", "T", "F", "S", "S"]
}

private func makeEntry(_ payload: StreakPayload?, at date: Date) -> ZaymaxStreakEntry {
    let labels = payload?.labels
    let weekdayOverride = labels?.weekdays?.filter { !$0.isEmpty }
    let weekdayLabels = weekdayOverride?.count == 7 ? weekdayOverride! : defaultWeekdayLabels()

    func entry(
        _ content: ZaymaxStreakEntry.Content,
        current: Int = 0,
        best: Int = 0,
        planned: Bool = false,
        done: Bool = false,
        days: [ZaymaxStreakDay]
    ) -> ZaymaxStreakEntry {
        ZaymaxStreakEntry(
            date: date,
            content: content,
            currentStreak: current,
            bestStreak: best,
            todayPlanned: planned,
            todayDone: done,
            days: days,
            doneLabel: resolvedStreakLabel(labels?.done, "streak.today.done"),
            pendingLabel: resolvedStreakLabel(labels?.pending, "streak.today.pending"),
            restLabel: resolvedStreakLabel(labels?.rest, "streak.today.rest"),
            streakLabel: resolvedStreakLabel(labels?.streak, "streak.current"),
            bestLabel: resolvedStreakLabel(labels?.best, "streak.best"),
            setupLabel: resolvedStreakLabel(labels?.setup, "streak.setup"),
            emptyLabel: NSLocalizedString("streak.empty", comment: "No streak data written yet"),
            weekdayLabels: weekdayLabels
        )
    }

    let calendar = StreakCalendar.calendar
    let now = calendar.startOfDay(for: date)
    let todayIndex = StreakCalendar.mondayIndex(now)
    let blankWeek = (0..<7).map { ZaymaxStreakDay(planned: false, done: false, isToday: $0 == todayIndex) }

    guard let payload, let snapshotDay = StreakCalendar.day(payload.today) else {
        return entry(.missing, days: blankWeek)
    }
    guard payload.hasPlan ?? true, payload.weekDays.count == 7 else {
        return entry(.noPlan, days: blankWeek)
    }

    let planned = payload.weekDays.map(\.planned)
    let snapshotPlanned = payload.todayPlanned ?? planned[StreakCalendar.mondayIndex(snapshotDay)]
    let best = max(payload.bestStreak, payload.currentStreak)

    if now <= snapshotDay {
        let days = (0..<7).map {
            ZaymaxStreakDay(planned: planned[$0], done: payload.weekDays[$0].done, isToday: $0 == todayIndex)
        }
        return entry(
            .streak,
            current: payload.currentStreak,
            best: best,
            planned: snapshotPlanned,
            done: payload.todayDone,
            days: days
        )
    }

    // Day rolled over since the app last wrote: the snapshot day stays credited
    // or becomes a miss, and so does every planned day in between.
    var missed = snapshotPlanned && !payload.todayDone
    let elapsed = calendar.dateComponents([.day], from: snapshotDay, to: now).day ?? 0
    if elapsed > 1 {
        for offset in 1..<min(elapsed, 8) {
            if let day = calendar.date(byAdding: .day, value: offset, to: snapshotDay),
               planned[StreakCalendar.mondayIndex(day)] {
                missed = true
            }
        }
    }
    let sameWeek = StreakCalendar.weekStart(snapshotDay) == StreakCalendar.weekStart(now)
    let days = (0..<7).map {
        ZaymaxStreakDay(
            planned: planned[$0],
            done: sameWeek && $0 < todayIndex && payload.weekDays[$0].done,
            isToday: $0 == todayIndex
        )
    }
    return entry(
        .streak,
        current: missed ? 0 : payload.currentStreak,
        best: best,
        planned: planned[todayIndex],
        done: false,
        days: days
    )
}

// MARK: Provider

struct ZaymaxStreakProvider: TimelineProvider {
    func placeholder(in context: Context) -> ZaymaxStreakEntry {
        let sample = StreakPayload(
            today: Self.dayKey(Date()),
            hasPlan: true,
            currentStreak: 4,
            bestStreak: 9,
            todayPlanned: true,
            todayDone: true,
            weekDays: [
                StreakPayloadDay(planned: true, done: true),
                StreakPayloadDay(planned: false, done: false),
                StreakPayloadDay(planned: true, done: true),
                StreakPayloadDay(planned: false, done: false),
                StreakPayloadDay(planned: true, done: false),
                StreakPayloadDay(planned: false, done: false),
                StreakPayloadDay(planned: false, done: false),
            ],
            labels: nil
        )
        return makeEntry(sample, at: Date())
    }

    func getSnapshot(in context: Context, completion: @escaping (ZaymaxStreakEntry) -> Void) {
        if context.isPreview {
            completion(placeholder(in: context))
            return
        }
        completion(makeEntry(Self.loadPayload(), at: Date()))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<ZaymaxStreakEntry>) -> Void) {
        let payload = Self.loadPayload()
        let calendar = StreakCalendar.calendar
        let now = Date()
        let midnight = calendar.startOfDay(for: now)
        // One entry now and one per upcoming local midnight for a week, so the
        // widget rolls "today" over without the app; the app reloads it on changes.
        var entries = [makeEntry(payload, at: now)]
        for offset in 1...7 {
            if let next = calendar.date(byAdding: .day, value: offset, to: midnight) {
                entries.append(makeEntry(payload, at: next))
            }
        }
        completion(Timeline(entries: entries, policy: .atEnd))
    }

    private static func loadPayload() -> StreakPayload? {
        guard
            let json = UserDefaults(suiteName: streakAppGroupIdentifier)?.string(forKey: streakPayloadKey),
            let data = json.data(using: .utf8)
        else { return nil }
        return try? JSONDecoder().decode(StreakPayload.self, from: data)
    }

    private static func dayKey(_ date: Date) -> String {
        let parts = StreakCalendar.calendar.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", parts.year ?? 1970, parts.month ?? 1, parts.day ?? 1)
    }
}

// MARK: Views

private struct StreakWeekDots: View {
    let entry: ZaymaxStreakEntry
    var dotSize: CGFloat = 8
    var showsLetters = false
    var accessory = false

    var body: some View {
        HStack(spacing: 0) {
            ForEach(0..<7, id: \.self) { index in
                let day = entry.days[index]
                VStack(spacing: 4) {
                    dot(day)
                    if showsLetters {
                        Text(entry.weekdayLabels[index])
                            .font(.system(size: 10, weight: day.isToday ? .bold : .medium, design: .rounded))
                            .foregroundColor(day.isToday ? streakForeground : streakMuted)
                    }
                }
                .frame(maxWidth: .infinity)
            }
        }
        .accessibilityHidden(true)
    }

    @ViewBuilder
    private func dot(_ day: ZaymaxStreakDay) -> some View {
        if day.done {
            Circle()
                .fill(accessory ? Color.primary : streakGold)
                .frame(width: dotSize, height: dotSize)
                .widgetAccentable()
        } else if day.planned {
            Circle()
                .strokeBorder(
                    accessory ? Color.primary.opacity(day.isToday ? 1 : 0.6) : (day.isToday ? streakForeground : streakMuted),
                    lineWidth: 1.5
                )
                .frame(width: dotSize, height: dotSize)
        } else {
            Circle()
                .fill(accessory ? Color.primary.opacity(0.25) : streakMuted.opacity(0.35))
                .frame(width: dotSize * 0.5, height: dotSize * 0.5)
                .frame(width: dotSize, height: dotSize)
        }
    }
}

private struct StreakStatusLine: View {
    let entry: ZaymaxStreakEntry
    var size: CGFloat = 13

    var body: some View {
        HStack(spacing: 5) {
            if entry.todayDone {
                Image(systemName: "checkmark.circle.fill")
                    .font(.system(size: size, weight: .semibold))
                    .foregroundColor(streakGold)
            }
            Text(entry.statusLabel)
                .font(.system(size: size, weight: .semibold, design: .rounded))
                .foregroundColor(entry.todayDone ? streakGold : streakForeground)
                .lineLimit(1)
                .minimumScaleFactor(0.75)
        }
    }
}

private struct StreakCount: View {
    let entry: ZaymaxStreakEntry
    var size: CGFloat = 40

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("\(entry.currentStreak)")
                .font(.system(size: size, weight: .semibold, design: .rounded))
                .monospacedDigit()
                .foregroundColor(streakForeground)
                .lineLimit(1)
                .minimumScaleFactor(0.6)
            Text("\(entry.streakLabel) · \(entry.bestLabel) \(entry.bestStreak)")
                .font(.system(size: 12, weight: .medium, design: .rounded))
                .foregroundColor(streakMuted)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
        }
    }
}

private struct StreakMessage: View {
    let text: String

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Image(systemName: "calendar")
                .font(.system(size: 18, weight: .semibold))
                .foregroundColor(streakGold)
            Text(text)
                .font(.system(size: 14, weight: .semibold, design: .rounded))
                .foregroundColor(streakForeground)
                .lineLimit(4)
                .minimumScaleFactor(0.8)
            Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

struct ZaymaxStreakView: View {
    @Environment(\.widgetFamily) private var family
    let entry: ZaymaxStreakEntry

    private var message: String? {
        switch entry.content {
        case .missing: return entry.emptyLabel
        case .noPlan: return entry.setupLabel
        case .streak: return nil
        }
    }

    private var accessibilityText: String {
        if let message { return message }
        return "\(entry.statusLabel). \(entry.streakLabel) \(entry.currentStreak), \(entry.bestLabel) \(entry.bestStreak)"
    }

    private var isAccessory: Bool {
        family == .accessoryCircular || family == .accessoryRectangular || family == .accessoryInline
    }

    @ViewBuilder
    private var content: some View {
        switch family {
        case .accessoryCircular:
            circular
        case .accessoryRectangular:
            rectangular
        case .systemMedium:
            medium
        default:
            small
        }
    }

    @ViewBuilder
    private var small: some View {
        if let message {
            StreakMessage(text: message)
        } else {
            VStack(alignment: .leading, spacing: 0) {
                StreakStatusLine(entry: entry)
                Spacer(minLength: 4)
                StreakCount(entry: entry)
                Spacer(minLength: 8)
                StreakWeekDots(entry: entry)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        }
    }

    @ViewBuilder
    private var medium: some View {
        if let message {
            StreakMessage(text: message)
        } else {
            HStack(alignment: .center, spacing: 16) {
                VStack(alignment: .leading, spacing: 0) {
                    StreakStatusLine(entry: entry)
                    Spacer(minLength: 4)
                    StreakCount(entry: entry, size: 44)
                }
                .frame(maxHeight: .infinity, alignment: .leading)
                StreakWeekDots(entry: entry, dotSize: 12, showsLetters: true)
                    .frame(maxWidth: .infinity)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
    }

    @ViewBuilder
    private var circular: some View {
        ZStack {
            AccessoryWidgetBackground()
            VStack(spacing: 0) {
                Image(systemName: entry.todayDone ? "checkmark" : "flame")
                    .font(.system(size: 12, weight: .bold))
                    .widgetAccentable()
                Text(entry.content == .streak ? "\(entry.currentStreak)" : "–")
                    .font(.system(size: 20, weight: .semibold, design: .rounded))
                    .monospacedDigit()
                    .minimumScaleFactor(0.6)
            }
        }
    }

    @ViewBuilder
    private var rectangular: some View {
        if let message {
            Text(message)
                .font(.system(size: 14, weight: .semibold, design: .rounded))
                .lineLimit(2)
                .minimumScaleFactor(0.8)
                .frame(maxWidth: .infinity, alignment: .leading)
        } else {
            VStack(alignment: .leading, spacing: 3) {
                HStack(spacing: 4) {
                    Image(systemName: entry.todayDone ? "checkmark.circle.fill" : "flame")
                        .font(.system(size: 12, weight: .bold))
                        .widgetAccentable()
                    Text(entry.statusLabel)
                        .font(.system(size: 14, weight: .semibold, design: .rounded))
                        .lineLimit(1)
                        .minimumScaleFactor(0.75)
                }
                Text("\(entry.streakLabel) \(entry.currentStreak) · \(entry.bestLabel) \(entry.bestStreak)")
                    .font(.system(size: 13, weight: .medium, design: .rounded))
                    .monospacedDigit()
                    .lineLimit(1)
                    .minimumScaleFactor(0.75)
                StreakWeekDots(entry: entry, dotSize: 7, accessory: true)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    @ViewBuilder
    var body: some View {
        let view = content
            .widgetURL(URL(string: "zaymax://"))
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(accessibilityText)
        if #available(iOS 17.0, *) {
            if isAccessory {
                view.containerBackground(.clear, for: .widget)
            } else {
                view.containerBackground(streakBackground, for: .widget)
            }
        } else if isAccessory {
            view
        } else {
            view
                .padding(16)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(streakBackground)
        }
    }
}

struct ZaymaxStreakWidget: Widget {
    let kind = "ZaymaxTrainingStreak"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: ZaymaxStreakProvider()) { entry in
            ZaymaxStreakView(entry: entry)
        }
        .configurationDisplayName("streak.title")
        .description("streak.description")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular])
    }
}
