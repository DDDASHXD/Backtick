import assert from "node:assert/strict"
import { test } from "node:test"

import { normalizePublicOrigin } from "../lib/normalize-public-origin"
import {
  mcpResourceForOrigin,
  originFromRequest,
  resolvePublicOrigin,
} from "../lib/public-origin"

test("originFromRequest prefers forwarded public host over localhost", () => {
  const request = new Request("http://127.0.0.1:3000/api/mcp", {
    headers: {
      host: "127.0.0.1:3000",
      "x-forwarded-host": "whackmd.example.com",
      "x-forwarded-proto": "https",
    },
  })
  assert.equal(originFromRequest(request), "https://whackmd.example.com")
  assert.equal(
    resolvePublicOrigin(request),
    "https://whackmd.example.com",
  )
  assert.equal(
    mcpResourceForOrigin(resolvePublicOrigin(request)),
    "https://whackmd.example.com/api/mcp",
  )
})

test("originFromRequest ignores bare localhost hosts", () => {
  const request = new Request("http://localhost:3000/api/mcp", {
    headers: { host: "localhost:3000" },
  })
  assert.equal(originFromRequest(request), null)
})

test("normalizePublicOrigin strips leaked container port on public hosts", () => {
  assert.equal(
    normalizePublicOrigin("https://whackmd.skxv.dev:3000"),
    "https://whackmd.skxv.dev",
  )
  assert.equal(
    normalizePublicOrigin("whackmd.skxv.dev:3000"),
    "https://whackmd.skxv.dev",
  )
  assert.equal(normalizePublicOrigin("http://localhost:3000"), "http://localhost:3000")
})

test("originFromRequest strips :3000 from forwarded public host", () => {
  const request = new Request("http://127.0.0.1:3000/api/mcp", {
    headers: {
      host: "127.0.0.1:3000",
      "x-forwarded-host": "whackmd.skxv.dev:3000",
      "x-forwarded-proto": "https",
    },
  })
  assert.equal(originFromRequest(request), "https://whackmd.skxv.dev")
})
