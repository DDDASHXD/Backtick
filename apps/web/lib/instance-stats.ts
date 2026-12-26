export const instanceStatsHeartbeatMs = 3 * 24 * 60 * 60 * 1000
export const instanceStatsStaleMs = 7 * 24 * 60 * 60 * 1000
export const instanceStatsCheckMs = 6 * 60 * 60 * 1000
export const defaultStatsCollector = "https://backtick.skxv.dev"
export const instanceStatsPath = "/api/instance-stats"

const instanceIdPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const versionPattern = /^[0-9A-Za-z.+-]{1,32}$/

export type InstanceHeartbeat = {
  instanceId: string
  version: string
}

export const isInstanceId = (value: unknown): value is string =>
  typeof value === "string" && instanceIdPattern.test(value)

export const isInstanceVersion = (value: unknown): value is string =>
  typeof value === "string" && versionPattern.test(value)

export const parseHeartbeat = (body: unknown): InstanceHeartbeat | null => {
  if (!body || typeof body !== "object") return null
  const instanceId = "instanceId" in body ? body.instanceId : undefined
  const version = "version" in body ? body.version : undefined
  if (!isInstanceId(instanceId) || !isInstanceVersion(version)) return null
  return { instanceId, version }
}

const envFlag = (value: string | undefined) => value?.trim().toLowerCase() ?? ""

export const telemetryDisabledByEnv = (
  env: Record<string, string | undefined> = process.env,
) => {
  const value = envFlag(env.BACKTICK_TELEMETRY)
  return value === "0" || value === "false" || value === "off" || value === "no"
}

export const telemetryForcedByEnv = (
  env: Record<string, string | undefined> = process.env,
) => {
  const value = envFlag(env.BACKTICK_TELEMETRY)
  return value === "1" || value === "true" || value === "on" || value === "yes"
}

export const isLocalStatsOrigin = (origin: string) => {
  try {
    const host = new URL(origin).hostname
    return host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]"
  } catch {
    return true
  }
}

export const statsCollectorOrigin = (
  env: Record<string, string | undefined> = process.env,
) => {
  const configured = env.BACKTICK_STATS_URL?.trim()
  if (configured) return configured.replace(/\/+$/, "")
  return defaultStatsCollector
}

export const heartbeatDue = (lastHeartbeatAt: Date | undefined, now = Date.now()) =>
  !lastHeartbeatAt || now - lastHeartbeatAt.getTime() >= instanceStatsHeartbeatMs

export const instanceIsStale = (lastSeen: Date, now = Date.now()) =>
  now - lastSeen.getTime() >= instanceStatsStaleMs
