import assert from "node:assert/strict"
import { test } from "node:test"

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
