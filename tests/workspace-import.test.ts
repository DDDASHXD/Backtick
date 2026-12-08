import assert from "node:assert/strict"
import { test } from "node:test"

import { hackmdNoteFolder, orderHackmdFolders } from "../lib/hackmd-import"
import {
  getHackmdAccount,
  getHackmdInventory,
  getHackmdNote,
  getHackmdSource,
  HackmdError,
} from "../lib/server/hackmd-api"
import { isWorkspaceSlug, parseWorkspaceSetup, suggestWorkspaceSlug } from "../lib/workspace-setup"

test("rebuilds nested folders by ID, preserving empty folders and duplicate names", () => {
  const { folders, depths } = orderHackmdFolders([
    { id: "child", parentFolderId: "parent", name: "Notes" },
    { id: "empty", parentFolderId: null, name: "Notes" },
    { id: "parent", parentFolderId: null, name: "Parent" },
  ])
  assert.deepEqual(
    folders.map(({ id }) => id),
    ["empty", "parent", "child"],
  )
  assert.equal(hackmdNoteFolder([{ id: "child" }, { id: "parent" }], depths), "child")
  assert.equal(hackmdNoteFolder([], depths), null)
  assert.equal(hackmdNoteFolder(undefined, depths), undefined)
  assert.throws(() => hackmdNoteFolder([{ id: "missing" }], depths), /missing/)
  assert.throws(
    () =>
      orderHackmdFolders([
        { id: "a", parentFolderId: "b", name: "A" },
        { id: "b", parentFolderId: "a", name: "B" },
      ]),
    /hierarchy/,
  )
})

test("validates custom workspace addresses and normalizes pre-invites", () => {
  const setup = {
    name: " Project ",
    slug: "project-1",
    invites: [{ email: " ADMIN@example.COM ", role: "admin" }],
  }
  assert.deepEqual(parseWorkspaceSetup(setup), {
    setup: {
      name: "Project",
      slug: "project-1",
      invites: [{ email: "admin@example.com", role: "admin" }],
    },
  })
  assert.ok(parseWorkspaceSetup({ ...setup, slug: "../project" }).error)
  assert.ok(
    parseWorkspaceSetup({
      ...setup,
      invites: [...setup.invites, { email: "admin@example.com", role: "member" }],
    }).error,
  )
  assert.ok(
    parseWorkspaceSetup({
      ...setup,
      invites: [{ email: "admin@example.com", role: "owner" }],
    }).error,
  )
  assert.ok(isWorkspaceSlug(suggestWorkspaceSlug(`${"a".repeat(59)} b`)))
})

test("keeps the selected account for in-app pre-invites and rejects invalid account IDs", () => {
  const selectedUserId = "0123456789abcdef01234567"
  const invite = { email: " Member@example.com ", role: "member", selectedUserId }
  const setup = { name: "Team", slug: "", invites: [invite] }

  assert.deepEqual(parseWorkspaceSetup(setup).setup?.invites, [
    { ...invite, email: "member@example.com" },
  ])
  assert.ok(
    parseWorkspaceSetup({
      ...setup,
      invites: [{ ...invite, selectedUserId: "not-an-account" }],
    }).error,
  )
})

test("uses the documented personal and team API paths without changing note content", async (t) => {
  const fixtures: Record<string, unknown> = {
    "/v1/me": {
      id: "account",
      name: "Account",
      teams: [{ id: "team-id", path: "team-address", name: "Project" }],
    },
    "/v1/folders": [],
    "/v1/notes": [{ id: "root-note", folderPaths: [] }],
    "/v1/teams/team-address/folders": [{ id: "f", name: "Folder", parentFolderId: null }],
    "/v1/teams/team-address/notes": [{ id: "nested-note", folderPaths: [{ id: "f" }] }],
    "/v1/teams/team-address/notes/nested-note": {
      id: "nested-note",
      title: "Work in progress",
      tags: ["status", "status", "other"],
      content: "---\ntitle: metadata\n---\n\n# Markdown\n\n- [x] Done",
    },
  }
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    const parsed = new URL(url)
    assert.equal(parsed.origin, "https://api.hackmd.io")
    assert.equal(new Headers(init.headers).get("authorization"), "Bearer example-token")
    assert.equal(init.redirect, "error")
    assert.ok(Object.hasOwn(fixtures, parsed.pathname), `No fixture for ${parsed.pathname}`)
    return Response.json(fixtures[parsed.pathname])
  })
  const account = await getHackmdAccount("example-token")
  const personal = getHackmdSource(account, "personal")
  const team = getHackmdSource(account, "team-team-id")
  assert.deepEqual((await getHackmdInventory("example-token", personal.apiPath)).notes, [
    { id: "root-note", folderId: null },
  ])
  assert.deepEqual((await getHackmdInventory("example-token", team.apiPath)).notes, [
    { id: "nested-note", folderId: "f" },
  ])
  const note = await getHackmdNote("example-token", team.apiPath, "nested-note")
  assert.deepEqual(note.tags, ["status", "other"])
  assert.equal(note.content, "---\ntitle: metadata\n---\n\n# Markdown\n\n- [x] Done")
})

test("reports the upstream retry window without exposing upstream error bodies", async (t) => {
  t.mock.method(
    globalThis,
    "fetch",
    async () =>
      new Response("private response", {
        status: 429,
        headers: { "Retry-After": "120" },
      }),
  )
  await assert.rejects(
    getHackmdAccount("example-token"),
    (error) =>
      error instanceof HackmdError &&
      error.status === 429 &&
      /2 minutes/.test(error.message) &&
      !error.message.includes("private response"),
  )
})
