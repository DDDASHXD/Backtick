import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { manifest } from "./dist/manifest.js"
import { definePlugin, app, el } from "./dist/index.js"
test("starter manifest", () =>
  assert.equal(
    manifest.parse(JSON.parse(readFileSync("example/manifest.json"))).id,
    "local.hello",
  ))
test("routes actions and requests", async () => {
  const sent = []
  globalThis.postMessage = (data) => sent.push(data)
  definePlugin(({ action }) => app.render(el("p", action)))
  assert.equal(sent.shift().render.text, "open")
  const pending = app.db.collection("messages").find()
  const req = sent.shift()
  globalThis.onmessage({
    data: { seq: req.seq, value: [{ data: { text: "Hello" } }] },
  })
  assert.equal((await pending)[0].data.text, "Hello")
})
