import { randomUUID } from "node:crypto"
import { readFileSync } from "node:fs"
import path from "node:path"

import { appUrl } from "@/lib/cookie"
import {
  heartbeatDue,
  instanceStatsCheckMs,
  instanceStatsPath,
  isLocalStatsOrigin,
  parseHeartbeat,
  statsCollectorOrigin,
  telemetryDisabledByEnv,
  telemetryForcedByEnv,
  type InstanceHeartbeat,
} from "@/lib/instance-stats"
import {
  ensureInstanceId,
  readInstanceStatsState,
  writeInstanceHeartbeatAt,
  writeTelemetryAllowed,
} from "@/lib/db"
import {
  countActiveNocoInstances,
  nocoDbCollectorEnabled,
  pruneStaleNocoInstances,
  upsertNocoInstance,
} from "@/lib/server/nocodb-instances"

const collectorActive = () =>
  nocoDbCollectorEnabled() &&
  (process.env.NODE_ENV === "production" || telemetryForcedByEnv())

const globalForStats = globalThis as unknown as {
  backtickStatsTimer?: ReturnType<typeof setInterval>
  backtickStatsStarted?: boolean
}

export const backtickVersion = () => {
  const tagged = process.env.BACKTICK_VERSION?.trim()
  if (tagged) return tagged
  try {
    const file = path.join(process.cwd(), "package.json")
    const parsed = JSON.parse(readFileSync(file, "utf8")) as { version?: string }
    if (parsed.version?.trim()) return parsed.version.trim()
  } catch {
    // Fall through to the known app version.
  }
  try {
    const file = path.join(process.cwd(), "apps/web/package.json")
    const parsed = JSON.parse(readFileSync(file, "utf8")) as { version?: string }
    if (parsed.version?.trim()) return parsed.version.trim()
  } catch {
    // Keep the fallback below.
  }
  return "0.0.0"
}

export const telemetryAllowed = async () => {
  if (telemetryDisabledByEnv()) return false
  const state = await readInstanceStatsState()
  return state.telemetryAllowed !== false
}

export const shouldSendInstanceStats = async () => {
  if (!(await telemetryAllowed())) return false
  if (telemetryForcedByEnv()) return true
  if (process.env.NODE_ENV !== "production") return false
  return !isLocalStatsOrigin(appUrl())
}

const currentHeartbeat = async (): Promise<InstanceHeartbeat> => ({
  instanceId: await ensureInstanceId(randomUUID),
  version: backtickVersion(),
})

const postHeartbeat = async (heartbeat: InstanceHeartbeat) => {
  const collector = statsCollectorOrigin()
  const response = await fetch(`${collector}${instanceStatsPath}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(heartbeat),
  })
  if (!response.ok) {
    throw new Error(`Instance stats collector returned ${response.status}`)
  }
}

export const sendInstanceHeartbeat = async (force = false) => {
  if (!(await shouldSendInstanceStats())) return { sent: false as const }
  const state = await readInstanceStatsState()
  if (!force && !heartbeatDue(state.lastHeartbeatAt)) return { sent: false as const }
  const heartbeat = await currentHeartbeat()
  if (collectorActive()) await upsertNocoInstance(heartbeat)
  else await postHeartbeat(heartbeat)
  await writeInstanceHeartbeatAt(new Date())
  return { sent: true as const, heartbeat }
}

export const collectInstanceHeartbeat = async (body: unknown) => {
  if (!collectorActive())
    return { ok: false as const, status: 503, error: "Instance stats are unavailable." }
  const heartbeat = parseHeartbeat(body)
  if (!heartbeat)
    return { ok: false as const, status: 400, error: "Invalid instance heartbeat." }
  await upsertNocoInstance(heartbeat)
  return { ok: true as const }
}

export const readInstanceStatsCount = async () => {
  if (!collectorActive())
    return { ok: false as const, status: 503, error: "Instance stats are unavailable." }
  return { ok: true as const, count: await countActiveNocoInstances() }
}

export const maintainInstanceStats = async () => {
  if (collectorActive()) {
    try {
      await pruneStaleNocoInstances()
    } catch (error) {
      console.error("Could not prune stale Backtick instances", error)
    }
  }
  try {
    await sendInstanceHeartbeat()
  } catch (error) {
    console.error("Could not send Backtick instance heartbeat", error)
  }
}

export const startInstanceStats = () => {
  if (globalForStats.backtickStatsStarted) return
  globalForStats.backtickStatsStarted = true
  void maintainInstanceStats()
  globalForStats.backtickStatsTimer = setInterval(() => {
    void maintainInstanceStats()
  }, instanceStatsCheckMs)
  globalForStats.backtickStatsTimer.unref?.()
}

export const setTelemetryAllowed = async (allowed: boolean) => {
  await writeTelemetryAllowed(allowed)
  if (allowed) {
    try {
      await sendInstanceHeartbeat(true)
    } catch (error) {
      console.error("Could not send Backtick instance heartbeat", error)
    }
  }
}
