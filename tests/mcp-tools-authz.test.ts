import assert from "node:assert/strict"
import { ObjectId } from "mongodb"
import { test } from "node:test"

import type { UserDoc } from "../lib/db"
import { NOTES_READ } from "../lib/mcp/scopes"
import { createNoteTool, listWorkspacesTool } from "../lib/mcp/tools"
import { runAsUser, setFallbackAuth } from "../lib/server/request-user"

const user = {
  _id: new ObjectId(),
  name: "Ada",
  email: "ada@example.com",
  passwordHash: "x",
  role: "member",
  disabled: false,
  createdAt: new Date(),
} as UserDoc

test("MCP tools reject calls without auth context", async () => {
  setFallbackAuth(null)
  const result = await listWorkspacesTool()
  assert.equal("isError" in result && result.isError, true)
})

test("MCP write tools reject read-only scopes before touching the database", async () => {
  const result = await runAsUser({ user, scopes: [NOTES_READ] }, () =>
    createNoteTool({ workspaceSlug: "personal", title: "Nope" }),
  )
  assert.equal("isError" in result && result.isError, true)
  assert.match(String(result.content[0]?.text), /notes:write/)
})
