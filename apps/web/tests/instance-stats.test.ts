import assert from "node:assert/strict"
import { test } from "node:test"

import {
  heartbeatDue,
  instanceIsStale,
  instanceStatsHeartbeatMs,
  instanceStatsStaleMs,
  isLocalStatsOrigin,
  parseHeartbeat,
  statsCollectorOrigin,
  telemetryDisabledByEnv,
  telemetryForcedByEnv,
} from "../lib/instance-stats"
import {
  countActiveNocoInstances,
  pruneStaleNocoInstances,
  readNocoDbConfig,
  upsertNocoInstance,
} from "../lib/server/nocodb-instances"

const instanceId = "2f1c0a6e-4b8d-4a21-9c3e-7d5a1b0f8e42"

test("heartbeats accept a permanent instance id and version", () => {
  assert.deepEqual(parseHeartbeat({ instanceId, version: "0.0.24" }), {
    instanceId,
    version: "0.0.24",
  })
  assert.equal(parseHeartbeat({ instanceId: "nope", version: "0.0.24" }), null)
  assert.equal(parseHeartbeat({ instanceId, version: "bad version" }), null)
})

test("telemetry can be forced off or on from the environment", () => {
  assert.equal(telemetryDisabledByEnv({ BACKTICK_TELEMETRY: "false" }), true)
  assert.equal(telemetryForcedByEnv({ BACKTICK_TELEMETRY: "true" }), true)
  assert.equal(telemetryDisabledByEnv({}), false)
  assert.equal(isLocalStatsOrigin("http://localhost:3000"), true)
  assert.equal(isLocalStatsOrigin("https://notes.example.com"), false)
  assert.equal(statsCollectorOrigin({}), "https://backtick.skxv.dev")
  assert.equal(
    statsCollectorOrigin({ BACKTICK_STATS_URL: "https://stats.example.com/" }),
    "https://stats.example.com",
  )
})

test("heartbeats and stale instances use multi-day windows", () => {
  const now = Date.parse("2026-12-26T12:00:00.000Z")
  assert.equal(heartbeatDue(undefined, now), true)
  assert.equal(
    heartbeatDue(new Date(now - instanceStatsHeartbeatMs + 1000), now),
    false,
  )
  assert.equal(
    heartbeatDue(new Date(now - instanceStatsHeartbeatMs), now),
    true,
  )
  assert.equal(
    instanceIsStale(new Date(now - instanceStatsStaleMs + 1000), now),
    false,
  )
  assert.equal(instanceIsStale(new Date(now - instanceStatsStaleMs), now), true)
})

test("NocoDB collector config stays on the server", () => {
  assert.equal(readNocoDbConfig({}), null)
  assert.deepEqual(
    readNocoDbConfig({
      NOCODB_URL: "https://noco.example.com/",
      NOCODB_TOKEN: "secret",
      NOCODB_TABLE_ID: "instances",
      NOCODB_BASE_ID: "p123",
    }),
    {
      url: "https://noco.example.com",
      token: "secret",
      tableId: "instances",
      baseId: "p123",
    },
  )
})

test("collector upserts heartbeats and drops stale instances", async () => {
  const records = [
    {
      id: 1,
      fields: {
        "instance-id": instanceId,
        version: "0.0.23",
        "first-seen": "2026-12-01T00:00:00.000Z",
        "last-seen": "2026-12-20T00:00:00.000Z",
      },
    },
    {
      id: 2,
      fields: {
        "instance-id": "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
        version: "0.0.20",
        "first-seen": "2026-11-01T00:00:00.000Z",
        "last-seen": "2026-12-01T00:00:00.000Z",
      },
    },
  ]
  const calls: { url: string; method: string; body?: string }[] = []
  const original = globalThis.fetch
  globalThis.fetch = (async (input, init) => {
    const url = String(input)
    const method = init?.method ?? "GET"
    calls.push({ url, method, body: typeof init?.body === "string" ? init.body : undefined })
    if (method === "GET" && url.includes("where=")) {
      return Response.json({ records: [records[0]] })
    }
    if (method === "GET") {
      return Response.json({ records, next: null })
    }
    return Response.json({ records: [{ id: 1 }] })
  }) as typeof fetch

  const config = {
    url: "https://noco.example.com",
    token: "secret",
    tableId: "instances",
    baseId: "p123",
  }
  try {
    const upsert = await upsertNocoInstance(
      { instanceId, version: "0.0.24" },
      new Date("2026-12-26T12:00:00.000Z"),
      config,
    )
    assert.equal(upsert.created, false)
    assert.equal(calls.some((call) => call.method === "PATCH"), true)
    assert.equal(
      await countActiveNocoInstances(Date.parse("2026-12-26T12:00:00.000Z"), config),
      1,
    )
    const pruned = await pruneStaleNocoInstances(
      Date.parse("2026-12-26T12:00:00.000Z"),
      config,
    )
    assert.deepEqual(pruned, { removed: 1, remaining: 1 })
    assert.equal(calls.some((call) => call.method === "DELETE"), true)
    assert.equal(
      calls.every((call) => !call.url.includes("secret") && call.body !== "secret"),
      true,
    )
  } finally {
    globalThis.fetch = original
  }
})
