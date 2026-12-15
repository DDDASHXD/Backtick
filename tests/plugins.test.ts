import test from "node:test"
import assert from "node:assert/strict"
import { generateKeyPairSync, sign } from "node:crypto"
import { zipSync, strToU8 } from "fflate"
import { unpack, verifyRelease, gitURL, request } from "../lib/plugins/packages"
import { manifest, newer } from "../lib/plugins/manifest"
import { listActions, registerPluginAction } from "../lib/actions/registry"
const theme = {
  apiVersion: 1,
  id: "test.example",
  version: "1.0.0",
  author: "Local",
  name: "Test",
  license: "MIT",
  description: "Fixture",
  theme: { background: "#abcdef" },
}
const archive = (m: object) =>
  zipSync({ "manifest.json": strToU8(JSON.stringify(m)) })
test("theme and command registration can be disposed repeatedly", () => {
  assert.equal(unpack(archive(theme)).m.theme?.background, "#abcdef")
  const initial = listActions().length
  for (let i = 0; i < 2; i++) {
    const remove = registerPluginAction({
      id: "plugin.test",
      category: "Edit",
      name: "Example",
      run() {},
    })
    assert.equal(listActions().length, initial + 1)
    remove()
    assert.equal(listActions().length, initial)
  }
})
test("invalid packages and undeclared permissions are rejected", () => {
  for (const bad of [
    { apiVersion: 2 },
    { id: "../test" },
    { theme: { background: "url(x)" } },
    { collections: [{ name: "abc" }] },
    { jobs: { minutes: 1 } },
    { commands: [{ name: "x", insert: "x" }] },
    { permissions: ["admin"] },
    { view: "Missing script" },
  ])
    assert.throws(() => unpack(archive({ ...theme, ...bad })))
  assert.throws(() => unpack(zipSync({ "../main.js": strToU8("x") })))
  assert.throws(() => unpack(zipSync({ "main.js": new Uint8Array(2100000) })))
  assert.ok(
    manifest.parse({
      ...theme,
      permissions: ["storage"],
      collections: [{ name: "messages", indexes: ["channel"] }],
    }),
  )
})
test("check signature against independently trusted key", () => {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519")
  const key = publicKey
    .export({ format: "der", type: "spki" })
    .toString("base64")
  const bytes = Buffer.from(archive(theme)),
    signature = sign(null, bytes, privateKey).toString("base64")
  verifyRelease(bytes, signature, key)
  bytes[0] ^= 1
  assert.throws(() => verifyRelease(bytes, signature, key))
})
test("resolve releases without executing git or private requests", async () => {
  assert.equal(
    gitURL("https://github.com/example/plugin.git"),
    "https://github.com/example/plugin/releases/latest/download/plugin.zip",
  )
  assert.ok(newer("1.10.0", "1.9.9"))
  await assert.rejects(request("https://127.0.0.1/test.zip"))
  await assert.rejects(request("http://example.com/x.zip"))
})
