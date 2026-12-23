import assert from "node:assert/strict"
import { test } from "node:test"
import {
  orderedMobileActions,
  replaceMobileAction,
} from "../lib/mobile-actions"
import {
  defaultPersonalAppearance,
  getAppearanceChanges,
  interfaceDefaults,
  parseAppearancePatch,
  resolvePersonalAppearance,
} from "../lib/personal-appearance"

test("legacy accounts get three actions mirrored for left-handed navigation", () => {
  const { preferences } = resolvePersonalAppearance({})
  assert.deepEqual(orderedMobileActions(preferences), [
    "home",
    "newQuickNote",
    "search",
  ])
  assert.deepEqual(
    orderedMobileActions({ ...preferences, mobileNavigation: "left" }),
    ["search", "newQuickNote", "home"]
  )
})

test("mobile choices swap, persist and mirror without changing saved order", () => {
  const initial = defaultPersonalAppearance.mobileActions
  const swapped = replaceMobileAction(initial, "home", "newQuickNote")
  assert.deepEqual(swapped, ["newQuickNote", "home", "search"])
  const mobileActions = replaceMobileAction(swapped, "search", "bookmarks")
  const appearance = { mobileActions, mobileNavigation: "left" }
  assert.deepEqual(parseAppearancePatch(appearance), appearance)
  const { preferences } = resolvePersonalAppearance({ appearance })
  assert.deepEqual(orderedMobileActions(preferences), [
    "bookmarks",
    "home",
    "newQuickNote",
  ])
  assert.deepEqual(
    orderedMobileActions({ ...preferences, mobileNavigation: "right" }),
    ["newQuickNote", "home", "bookmarks"]
  )
  assert.deepEqual(
    getAppearanceChanges(
      defaultPersonalAppearance,
      JSON.parse(JSON.stringify(interfaceDefaults))
    ),
    {}
  )
})

test("mobile action lists reject duplicates, unknown actions and wrong lengths", () => {
  for (const mobileActions of [
    ["home", "home", "search"],
    ["home", "invalid", "search"],
    ["home", "search"],
    null,
  ]) {
    assert.equal(parseAppearancePatch({ mobileActions }), null)
    assert.deepEqual(
      resolvePersonalAppearance({ appearance: { mobileActions } }).preferences
        .mobileActions,
      interfaceDefaults.mobileActions
    )
  }
})
