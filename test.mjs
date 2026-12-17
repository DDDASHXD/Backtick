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
test("public mounts require an instance server entry", () => {
  const pkg = JSON.parse(readFileSync("example/manifest.json"))
  pkg.mounts = ["/example"]
  assert.equal(manifest.safeParse(pkg).success, false)
  assert.ok(manifest.parse({ ...pkg, scopes: ["instance"], server: true }))
})
test("raw view requests return the original response", async () => {
  const response = new Response("ok", { status: 201 })
  globalThis.__backtick = {
    fetch: async (init, query) => {
      assert.equal(init.method, "PUT")
      assert.equal(query, "a=b")
      return response
    },
  }
  try {
    assert.equal(await app.fetch({ method: "PUT" }, "a=b"), response)
  } finally {
    delete globalThis.__backtick
  }
})
