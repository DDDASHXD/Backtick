import assert from "node:assert/strict"
import { test } from "node:test"

import { getSidebarAutoCollapseScope } from "../lib/sidebar-preference"

test("settings tabs share a collapse scope until the user leaves that settings area", () => {
  for (const path of ["/settings", "/settings/account", "/settings/editor", "/admin", "/admin/appearance"])
    assert.equal(getSidebarAutoCollapseScope(path), "/settings")

  assert.equal(getSidebarAutoCollapseScope("/w/team/settings"), "/w/team/settings")
  assert.equal(getSidebarAutoCollapseScope("/w/team/settings/members"), "/w/team/settings")
  assert.equal(getSidebarAutoCollapseScope("/w/other/settings/"), "/w/other/settings")
})

test("each note collapses independently while other workspace routes keep the preferred width", () => {
  assert.equal(getSidebarAutoCollapseScope("/w/team/note/first"), "/w/team/note/first")
  assert.equal(getSidebarAutoCollapseScope("/w/team/note/second"), "/w/team/note/second")
  assert.equal(getSidebarAutoCollapseScope("/shared/note/first"), "/shared/note/first")

  for (const path of ["/", "/notifications", "/w/settings", "/w/team/folder/notes", "/settings-old", "/s/shared"])
    assert.equal(getSidebarAutoCollapseScope(path), null, path)
})
