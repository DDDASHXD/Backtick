import assert from "node:assert/strict"
import { ObjectId } from "mongodb"
import { test } from "node:test"

import type { UserDoc } from "../lib/db"
import { NOTES_READ } from "../lib/mcp/scopes"
import { createNoteTool, listWorkspacesTool } from "../lib/mcp/tools"
import { validWorkspaceIds } from "../lib/server/oauth"
import { canAccessWorkspace, runAsUser, setFallbackAuth } from "../lib/server/request-user"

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

test("OAuth requires a nonempty workspace grant and isolates concurrent requests", async () => {
  const ids = Array.from({ length: 3 }, () => new ObjectId().toString())
  for (const invalid of [undefined, null, [], "*", [ids[0], "invalid"]]) {
    assert.equal(validWorkspaceIds(invalid), false)
  }
  assert.equal(validWorkspaceIds(ids), true)
  const auth = { user, scopes: [NOTES_READ] } as const
  const access = (workspaceIds?: string[]) =>
    runAsUser({ ...auth, workspaceIds }, async () => {
      await Promise.resolve()
      return ids.map(canAccessWorkspace)
    })
  assert.deepEqual(await Promise.all([access(ids.slice(0, 2)), access(ids.slice(2)), access()]), [
    [true, true, false],
    [false, false, true],
    [true, true, true],
  ])
})
