import ExpoModulesCore
import Foundation
import HealthKit
import WorkoutKit

/**
 Vela's sessions on the athlete's Apple Watch, through WorkoutKit.

 The portal turns her coming week into plain workouts (packages/shared appleWorkout.ts:
 warm-up, blocks of work and recovery, cool-down, alerts in bpm or m/s) and the app hands
 them here as JSON. `sync` makes the watch match: each plan's id is the session's id, so a
 session that moves or changes replaces its own workout, and one that goes is removed.

 WorkoutKit is iOS 17+. The app supports 16.4, so the framework is weak-linked (podspec)
 and everything that touches it sits behind `#available`. On older phones `status` says
 so and nothing else runs.
 */
public class VelaWatchModule: Module {
  public func definition() -> ModuleDefinition {
    Name("VelaWatch")

    AsyncFunction("status") { (promise: Promise) in
      Task { promise.resolve(await WatchBridge.status() as Any) }
    }

    AsyncFunction("requestAuthorization") { (promise: Promise) in
      Task { promise.resolve(await WatchBridge.requestAuthorization() as Any) }
    }

    AsyncFunction("sync") { (json: String, promise: Promise) in
      Task {
        do {
          promise.resolve(try await WatchBridge.sync(json) as Any)
        } catch {
          promise.reject("ERR_VELA_WATCH_SYNC", error.localizedDescription)
        }
      }
    }

    AsyncFunction("removeAll") { (promise: Promise) in
      Task {
        await WatchBridge.removeAll()
        promise.resolve()
      }
    }
  }
}

enum WatchBridgeError: LocalizedError {
  case unsupported
  case notAuthorized

  var errorDescription: String? {
    switch self {
    case .unsupported: return "This iPhone can't send workouts to an Apple Watch."
    case .notAuthorized: return "Vela isn't allowed to send workouts to your Apple Watch."
    }
  }
}

/// The module's door: answers on any iOS, and only reaches WorkoutKit on 17+.
enum WatchBridge {
  static func status() async -> [String: Any] {
    guard #available(iOS 17.0, *) else { return ["supported": false, "reason": "ios"] }
    return await Scheduler.status()
  }

  static func requestAuthorization() async -> String {
    guard #available(iOS 17.0, *), WorkoutScheduler.isSupported else { return "unsupported" }
    return Scheduler.name(await WorkoutScheduler.shared.requestAuthorization())
  }

  static func sync(_ json: String) async throws -> [String: Any] {
    guard #available(iOS 17.0, *) else { throw WatchBridgeError.unsupported }
    return try await Scheduler.sync(json)
  }

  static func removeAll() async {
    guard #available(iOS 17.0, *), WorkoutScheduler.isSupported else { return }
    await WorkoutScheduler.shared.removeAllWorkouts()
    UserDefaults.standard.removeObject(forKey: Scheduler.signaturesKey)
  }
}

/* ============ what the portal sends (WatchPlan in appleWorkout.ts) ============ */

struct PlanIn: Decodable {
  let id: String
  let date: String
  let signature: String
  let workout: WorkoutIn
}

struct WorkoutIn: Decodable {
  let activity: String
  let location: String
  let name: String
  let warmup: StepIn?
  let blocks: [BlockIn]
  let cooldown: StepIn?
}

struct BlockIn: Decodable {
  let iterations: Int
  let steps: [IntervalIn]
}

struct IntervalIn: Decodable {
  let purpose: String
  let goal: GoalIn
  let alert: AlertIn?
  let name: String?

  var step: StepIn { StepIn(goal: goal, alert: alert, name: name) }
}

struct StepIn: Decodable {
  let goal: GoalIn
  let alert: AlertIn?
  let name: String?
}

struct GoalIn: Decodable {
  let kind: String
  let seconds: Double?
  let meters: Double?
}

struct AlertIn: Decodable {
  let kind: String
  let min: Double?
  let max: Double?
  let zone: Int?
}

/* ============ WorkoutKit ============ */

@available(iOS 17.0, *)
enum Scheduler {
  /// Plan id → signature of what is on the watch, so an unchanged plan is left alone.
  static let signaturesKey = "vela.watch.signatures"

  static func name(_ state: WorkoutScheduler.AuthorizationState) -> String {
    switch state {
    case .notDetermined: return "notDetermined"
    case .restricted: return "restricted"
    case .denied: return "denied"
    case .authorized: return "authorized"
    @unknown default: return "unknown"
    }
  }

  static func status() async -> [String: Any] {
    guard WorkoutScheduler.isSupported else { return ["supported": false, "reason": "device"] }
    let scheduler = WorkoutScheduler.shared
    let state = await scheduler.authorizationState
    var out: [String: Any] = [
      "supported": true,
      "authorization": name(state),
      "limit": WorkoutScheduler.maxAllowedScheduledWorkoutCount,
    ]
    if state == .authorized {
      out["scheduled"] = await scheduler.scheduledWorkouts.count
    }
    return out
  }

  static func sync(_ json: String) async throws -> [String: Any] {
    guard WorkoutScheduler.isSupported else { throw WatchBridgeError.unsupported }
    let scheduler = WorkoutScheduler.shared
    guard await scheduler.authorizationState == .authorized else {
      throw WatchBridgeError.notAuthorized
    }

    let plans = try JSONDecoder().decode([PlanIn].self, from: Data(json.utf8))
    // Soonest first, and no more than Apple lets one app schedule.
    let wanted = Array(
      plans.sorted { $0.date < $1.date }.prefix(WorkoutScheduler.maxAllowedScheduledWorkoutCount))
    var wantedById: [String: PlanIn] = [:]
    for p in wanted { wantedById[p.id.lowercased()] = p }

    let stored = UserDefaults.standard.dictionary(forKey: signaturesKey) as? [String: String] ?? [:]
    var signatures: [String: String] = [:]
    var kept = 0
    var removed = 0

    // What is on the watch already: keep it when it is still wanted, unchanged, on its day.
    var onWatch = Set<String>()
    for item in await scheduler.scheduledWorkouts {
      let id = item.plan.id.uuidString.lowercased()
      if let want = wantedById[id], stored[id] == want.signature, sameDay(item.date, want.date),
        !onWatch.contains(id)
      {
        onWatch.insert(id)
        signatures[id] = want.signature
        kept += 1
        continue
      }
      await scheduler.remove(item.plan, at: item.date)
      removed += 1
    }

    var added = 0
    var skipped: [String] = []
    for p in wanted where !onWatch.contains(p.id.lowercased()) {
      guard let uuid = UUID(uuidString: p.id), let when = components(p.date),
        let workout = build(p.workout)
      else {
        skipped.append(p.id)
        continue
      }
      await scheduler.schedule(WorkoutPlan(.custom(workout), id: uuid), at: when)
      signatures[p.id.lowercased()] = p.signature
      added += 1
    }

    UserDefaults.standard.set(signatures, forKey: signaturesKey)
    return [
      "added": added,
      "removed": removed,
      "kept": kept,
      "skipped": skipped,
      "onWatch": kept + added,
      "limit": WorkoutScheduler.maxAllowedScheduledWorkoutCount,
    ]
  }

  /// "2026-12-08" as that day at 06:00 in her own calendar. A session that reaches the
  /// watch later on its own day goes in at the next minute instead, never in the past.
  static func components(_ ymd: String) -> DateComponents? {
    let parts = ymd.split(separator: "-").compactMap { Int($0) }
    guard parts.count == 3 else { return nil }
    let calendar = Calendar.current
    var c = DateComponents()
    c.calendar = calendar
    c.year = parts[0]
    c.month = parts[1]
    c.day = parts[2]
    c.hour = 6
    c.minute = 0
    let soon = Date().addingTimeInterval(60)
    let now = calendar.dateComponents([.year, .month, .day, .hour, .minute], from: soon)
    if now.year == c.year, now.month == c.month, now.day == c.day,
      let h = now.hour, let m = now.minute, h * 60 + m > 6 * 60
    {
      c.hour = h
      c.minute = m
    }
    return c
  }

  static func sameDay(_ c: DateComponents, _ ymd: String) -> Bool {
    guard let want = components(ymd) else { return false }
    return c.year == want.year && c.month == want.month && c.day == want.day
  }

  static func build(_ w: WorkoutIn) -> CustomWorkout? {
    let activity: HKWorkoutActivityType
    switch w.activity {
    case "running": activity = .running
    case "cycling": activity = .cycling
    case "walking": activity = .walking
    case "hiking": activity = .hiking
    default: return nil
    }
    guard CustomWorkout.supportsActivity(activity) else { return nil }
    let location: HKWorkoutSessionLocationType = w.location == "indoor" ? .indoor : .outdoor

    func goal(_ g: GoalIn) -> WorkoutGoal {
      let made: WorkoutGoal
      switch g.kind {
      case "time":
        guard let s = g.seconds, s > 0 else { return .open }
        made = .time(s, .seconds)
      case "distance":
        guard let m = g.meters, m > 0 else { return .open }
        made = .distance(m, .meters)
      default:
        return .open
      }
      return CustomWorkout.supportsGoal(made, activity: activity, location: location) ? made : .open
    }

    func alert(_ a: AlertIn?) -> (any WorkoutAlert)? {
      guard let a else { return nil }
      var made: (any WorkoutAlert)?
      switch a.kind {
      case "heartRate":
        if let lo = a.min, let hi = a.max, lo < hi { made = HeartRateRangeAlert.heartRate(lo...hi) }
      case "heartRateZone":
        if let z = a.zone, (1...5).contains(z) { made = HeartRateZoneAlert.heartRate(zone: z) }
      case "speed":
        if let lo = a.min, let hi = a.max, lo < hi {
          made = SpeedRangeAlert.speed(lo...hi, unit: .metersPerSecond, metric: .current)
        }
      default:
        break
      }
      guard let made, CustomWorkout.supportsAlert(made, activity: activity, location: location)
      else { return nil }
      return made
    }

    func step(_ s: StepIn) -> WorkoutStep {
      // Step names show on the watch from watchOS 11; before that the step goes unnamed.
      if #available(iOS 18.0, *), let name = s.name, !name.isEmpty {
        return WorkoutStep(goal: goal(s.goal), alert: alert(s.alert), displayName: name)
      }
      return WorkoutStep(goal: goal(s.goal), alert: alert(s.alert))
    }

    let blocks = w.blocks.map { b in
      IntervalBlock(
        steps: b.steps.map { s in
          IntervalStep(s.purpose == "recovery" ? .recovery : .work, step: step(s.step))
        },
        iterations: max(1, b.iterations))
    }
    guard !blocks.isEmpty || w.warmup != nil || w.cooldown != nil else { return nil }

    return CustomWorkout(
      activity: activity,
      location: location,
      displayName: w.name,
      warmup: w.warmup.map(step),
      blocks: blocks,
      cooldown: w.cooldown.map(step))
  }
}
