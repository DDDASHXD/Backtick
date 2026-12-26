import {
  instanceIsStale,
  isInstanceId,
  isInstanceVersion,
  type InstanceHeartbeat,
} from "@/lib/instance-stats"

type Environment = Record<string, string | undefined>

type NocoRecord = {
  id: string
  instanceId: string
  version: string
  firstSeen: Date | null
  lastSeen: Date | null
}

export type NocoDbConfig = {
  url: string
  token: string
  tableId: string
  baseId?: string
}

const trimSlash = (value: string) => value.replace(/\/+$/, "")

export const readNocoDbConfig = (
  env: Environment = process.env,
): NocoDbConfig | null => {
  const url = env.NOCODB_URL?.trim()
  const token = env.NOCODB_TOKEN?.trim()
  const tableId = env.NOCODB_TABLE_ID?.trim()
  const baseId = env.NOCODB_BASE_ID?.trim()
  if (!url || !token || !tableId) return null
  return { url: trimSlash(url), token, tableId, baseId: baseId || undefined }
}

export const nocoDbCollectorEnabled = (env: Environment = process.env) =>
  Boolean(readNocoDbConfig(env))

const recordsPath = (config: NocoDbConfig) =>
  config.baseId
    ? `${config.url}/api/v3/data/${encodeURIComponent(config.baseId)}/${encodeURIComponent(config.tableId)}/records`
    : `${config.url}/api/v2/tables/${encodeURIComponent(config.tableId)}/records`

const nocoFetch = async (
  config: NocoDbConfig,
  path: string,
  init: RequestInit = {},
) => {
  const response = await fetch(path, {
    ...init,
    headers: {
      "xc-token": config.token,
      Accept: "application/json",
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...init.headers,
    },
  })
  if (!response.ok) {
    const detail = await response.text().catch(() => "")
    throw new Error(
      `NocoDB request failed (${response.status})${detail ? `: ${detail.slice(0, 200)}` : ""}`,
    )
  }
  if (response.status === 204) return null
  const text = await response.text()
  return text ? (JSON.parse(text) as unknown) : null
}

const asDate = (value: unknown) => {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value
  if (typeof value !== "string" && typeof value !== "number") return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

const field = (record: Record<string, unknown>, ...names: string[]) => {
  for (const name of names) {
    if (record[name] !== undefined) return record[name]
  }
  const fields = record.fields
  if (fields && typeof fields === "object") {
    const nested = fields as Record<string, unknown>
    for (const name of names) {
      if (nested[name] !== undefined) return nested[name]
    }
  }
  return undefined
}

const parseRecord = (value: unknown): NocoRecord | null => {
  if (!value || typeof value !== "object") return null
  const record = value as Record<string, unknown>
  const id = record.id ?? record.Id
  const instanceId = field(record, "instance-id", "instance_id", "instanceId")
  if ((typeof id !== "string" && typeof id !== "number") || !isInstanceId(instanceId))
    return null
  const versionValue = field(record, "version")
  return {
    id: String(id),
    instanceId,
    version: isInstanceVersion(versionValue) ? versionValue : "",
    firstSeen: asDate(field(record, "first-seen", "first_seen", "firstSeen")),
    lastSeen: asDate(field(record, "last-seen", "last_seen", "lastSeen")),
  }
}

const listPage = (payload: unknown) => {
  if (!payload || typeof payload !== "object") return { records: [] as unknown[], next: null as string | null }
  const body = payload as Record<string, unknown>
  const records = Array.isArray(body.records)
    ? body.records
    : Array.isArray(body.list)
      ? body.list
      : []
  const next = typeof body.next === "string" ? body.next : null
  const pageInfo = body.pageInfo
  const v2More =
    pageInfo &&
    typeof pageInfo === "object" &&
    "isLastPage" in pageInfo &&
    (pageInfo as { isLastPage?: boolean }).isLastPage === false
  return { records, next, v2More: Boolean(v2More) }
}

export const listNocoInstances = async (config = readNocoDbConfig()) => {
  if (!config) throw new Error("NocoDB is not configured.")
  const records: NocoRecord[] = []
  let url: string | null = `${recordsPath(config)}?limit=100&pageSize=100`
  let page = 1
  while (url) {
    const payload = await nocoFetch(config, url)
    const parsed = listPage(payload)
    for (const item of parsed.records) {
      const record = parseRecord(item)
      if (record) records.push(record)
    }
    if (parsed.next) {
      url = parsed.next.startsWith("http") ? parsed.next : `${config.url}${parsed.next}`
      continue
    }
    if (parsed.v2More) {
      page += 1
      url = `${recordsPath(config)}?limit=100&pageSize=100&offset=${(page - 1) * 100}`
      continue
    }
    url = null
  }
  return records
}

const findNocoInstance = async (config: NocoDbConfig, instanceId: string) => {
  const where = encodeURIComponent(`(instance-id,eq,${instanceId})`)
  const payload = await nocoFetch(
    config,
    `${recordsPath(config)}?limit=1&pageSize=1&where=${where}`,
  )
  const parsed = listPage(payload)
  for (const item of parsed.records) {
    const record = parseRecord(item)
    if (record?.instanceId === instanceId) return record
  }
  return null
}

const writeBody = (
  config: NocoDbConfig,
  fields: Record<string, string>,
  id?: string,
) =>
  config.baseId
    ? id
      ? [{ id: Number.isNaN(Number(id)) ? id : Number(id), fields }]
      : [{ fields }]
    : id
      ? [{ Id: Number.isNaN(Number(id)) ? id : Number(id), ...fields }]
      : [fields]

export const upsertNocoInstance = async (
  heartbeat: InstanceHeartbeat,
  now = new Date(),
  config = readNocoDbConfig(),
) => {
  if (!config) throw new Error("NocoDB is not configured.")
  const stamp = now.toISOString()
  const existing = await findNocoInstance(config, heartbeat.instanceId)
  if (existing) {
    await nocoFetch(config, recordsPath(config), {
      method: "PATCH",
      body: JSON.stringify(
        writeBody(
          config,
          { version: heartbeat.version, "last-seen": stamp },
          existing.id,
        ),
      ),
    })
    return { created: false }
  }
  try {
    await nocoFetch(config, recordsPath(config), {
      method: "POST",
      body: JSON.stringify(
        writeBody(config, {
          "instance-id": heartbeat.instanceId,
          version: heartbeat.version,
          "first-seen": stamp,
          "last-seen": stamp,
        }),
      ),
    })
    return { created: true }
  } catch (error) {
    const raced = await findNocoInstance(config, heartbeat.instanceId)
    if (!raced) throw error
    await nocoFetch(config, recordsPath(config), {
      method: "PATCH",
      body: JSON.stringify(
        writeBody(
          config,
          { version: heartbeat.version, "last-seen": stamp },
          raced.id,
        ),
      ),
    })
    return { created: false }
  }
}

const deleteRecords = async (config: NocoDbConfig, ids: string[]) => {
  for (let index = 0; index < ids.length; index += 10) {
    const batch = ids.slice(index, index + 10)
    await nocoFetch(config, recordsPath(config), {
      method: "DELETE",
      body: JSON.stringify(
        batch.map((id) =>
          config.baseId
            ? { id: Number.isNaN(Number(id)) ? id : Number(id) }
            : { Id: Number.isNaN(Number(id)) ? id : Number(id) },
        ),
      ),
    })
  }
}

export const pruneStaleNocoInstances = async (
  now = Date.now(),
  config = readNocoDbConfig(),
) => {
  if (!config) throw new Error("NocoDB is not configured.")
  const records = await listNocoInstances(config)
  const stale = records.filter((record) => {
    const seen = record.lastSeen ?? record.firstSeen
    return !seen || instanceIsStale(seen, now)
  })
  if (stale.length) await deleteRecords(config, stale.map((record) => record.id))
  return { removed: stale.length, remaining: records.length - stale.length }
}

export const countActiveNocoInstances = async (
  now = Date.now(),
  config = readNocoDbConfig(),
) => {
  if (!config) throw new Error("NocoDB is not configured.")
  const records = await listNocoInstances(config)
  const active = new Set<string>()
  for (const record of records) {
    const seen = record.lastSeen ?? record.firstSeen
    if (seen && !instanceIsStale(seen, now)) active.add(record.instanceId)
  }
  return active.size
}
