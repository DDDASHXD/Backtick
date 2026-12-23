import { test } from "node:test"
import assert from "node:assert/strict"
import { evaluate, Hooks, Lifetime } from "../lib/plugins/runtime"
import { selected } from "../lib/plugins/choices"
import type { Active } from "../lib/plugins/manifest"
test("a failed entry unregisters its hooks and disposal is repeatable", async () => {
  const life = new Lifetime("test.entry"),
    hooks = new Hooks()
  await assert.rejects(
    life.start(
      evaluate(
        'module.exports=({onUnload,hooks})=>{onUnload(hooks.register("navigate",()=>"/changed"));throw Error("broken")}',
      ),
      { hooks },
    ),
  )
  assert.equal(hooks.run("navigate", "/original"), "/original")
  await life.close()
  assert.ok(life.controller.signal.aborted)
})
test("disabled replacements fall back while enabling a competitor preserves explicit selection", () => {
  const items = ["first", "second"].map((id) => ({
    m: { id, replaces: ["sidebar"] },
    enabledScopes: ["personal"],
  })) as Active[]
  const choices = [
    { scope: "personal" as const, name: "sidebar", plugin: "first" },
  ]
  assert.equal(selected(items, [], "sidebar"), undefined)
  assert.equal(selected(items, choices, "sidebar"), items[0])
  items[0].enabledScopes = []
  assert.equal(selected(items, choices, "sidebar"), undefined)
})

import { matchMount } from "../lib/plugins/mounts"
import { manifest } from "../lib/plugins/manifest"
import { transport } from "../lib/plugins/transport"

test("mounts are instance-only and resolve by segment, specificity and stable id", () => {
  const pkg = {
    apiVersion: 3,
    name: "Test",
    id: "local.test",
    version: "1.0.0",
    description: "",
    license: "MIT",
    author: "Test",
    mounts: ["/test"],
  }
  assert.equal(manifest.safeParse(pkg).success, false)
  const server = { ...pkg, server: true, scopes: ["instance"] }
  assert.ok(manifest.safeParse(server).success)
  assert.equal(
    manifest.safeParse({ ...server, mounts: ["//example"] }).success,
    false,
  )
  const plugins = [
    { _id: "z", m: { mounts: ["/test", "/test/child"] } },
    { _id: "a", m: { mounts: ["/test"] } },
  ]
  assert.equal(matchMount("/testing", plugins), "")
  assert.equal(matchMount("/test", plugins), "a")
  assert.equal(matchMount("/test/child/a.txt", plugins), "z")
  assert.equal(
    matchMount("/other", [{ _id: "root", m: { mounts: ["/"] } }]),
    "root",
  )
})

test("reactive transforms invalidate on registration, explicit update and disposal", () => {
  const hooks = new Hooks()
  let calls = 0
  const stop = hooks.subscribe(() => calls++)
  const remove = hooks.register("slot.page", (value) => [value])
  assert.deepEqual(hooks.run("slot.page", 1), [1])
  hooks.invalidate()
  remove()
  stop()
  hooks.invalidate()
  assert.equal(calls, 3)
  assert.equal(hooks.run("slot.page", 1), 1)
})

test("extension transport preserves raw bytes, headers and query", async (t) => {
  const body = new Uint8Array([0, 255])
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    assert.equal(url, "/api/extensions/test.raw?q=a+b")
    assert.equal(init.method, "PUT")
    assert.equal(new Headers(init.headers).get("x-backtick"), "plugins")
    assert.equal(
      new Headers(init.headers).get("accept"),
      "application/octet-stream",
    )
    assert.equal(init.body, body)
    return new Response(body)
  })
  const response = await transport("test.raw")(
    { method: "PUT", headers: { accept: "application/octet-stream" }, body },
    "q=a%20b",
  )
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), body)
})
