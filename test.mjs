import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { manifest } from "./dist/manifest.js"
import { app } from "./dist/index.js"
test("starter manifest", () =>
  assert.equal(
    manifest.parse(JSON.parse(readFileSync("example/manifest.json"))).id,
    "local.hello",
  ))
test("uses native view context", async () => {
  globalThis.__backtick = {
    scope: "workspace",
    request: async (_, args) => args,
  }
  try {
    assert.deepEqual(await app.settings.read(), { scope: "workspace" })
    assert.deepEqual(await app.http.request("issues"), {
      action: "issues",
      body: undefined,
    })
  } finally {
    delete globalThis.__backtick
  }
})
