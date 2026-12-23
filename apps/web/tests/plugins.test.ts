import test from "node:test"
import assert from "node:assert/strict"
import { catalogue, downloadRelease, readCatalog, repository } from "../lib/plugins/catalog"
import { zipSync, strToU8 } from "fflate"
import { unpack, digest, DownloadError, gitURL, request } from "../lib/plugins/packages"
import { manifest, newer } from "../lib/plugins/manifest"
import { listActions, registerPluginAction } from "../lib/actions/registry"
const theme = {
  apiVersion: 3,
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
test("invalid packages and obsolete permissions are rejected", () => {
  for (const bad of [
    { apiVersion: 1 },
    { id: "../test" },
    { theme: { background: "url(x)" } },
    { apiVersion: 2 },
    { jobs: { minutes: 1 } },
    { client:true },
    { permissions: ["admin"] },
    { view: "Missing script" },
  ])
    assert.throws(() => unpack(archive({ ...theme, ...bad })))
  assert.throws(() => unpack(zipSync({ "../main.js": strToU8("x") })))
  assert.throws(() => unpack(zipSync({ "main.js": new Uint8Array(2100000) })))
  assert.ok(
    manifest.parse({
      ...theme,

      collections: [{ name: "messages", indexes: ["channel"] }],
    }),
  )
})
test("catalog refresh reads the default branch and falls back on API rate limits", async () => {
  const repo = "https://github.com/example/catalog"
  let calls = 0
  const download: typeof request = async (url, approved, headers) => {
    calls++
    if (calls === 3) {
      assert.equal(url, "https://raw.githubusercontent.com/example/catalog/HEAD/plugins.json")
    } else {
      assert.equal(url, "https://api.github.com/repos/example/catalog/contents/plugins.json")
      assert.equal(approved, false)
      assert.equal(headers?.Accept, "application/vnd.github.raw+json")
      assert.equal(headers?.["Cache-Control"], "no-cache")
      if (calls === 2) throw new DownloadError(403)
    }
    return Buffer.from("[]")
  }
  assert.deepEqual(await readCatalog(repo, download), [])
  assert.deepEqual(await readCatalog(repo, download), [])
  assert.equal(calls, 3)
})

test("malformed catalog JSON identifies the file without exposing its contents", async () => {
  await assert.rejects(
    readCatalog("https://github.com/example/catalog", async () =>
      Buffer.from('[{"author": SKXV}]'),
    ),
    { message: "The catalog repository contains invalid JSON in plugins.json" },
  )
})

test("catalog pins GitHub assets, manifests and bytes", async () => {
  const url = "https://github.com/test/example"
  for (const bad of [
    url + "/../",
    url + "?q",
    "https://github.com.evil/test/example",
    "http://localhost/test",
  ])
    assert.equal(repository.safeParse(bad).success, false)
  const bytes = Buffer.from(archive(theme))
  const [entry] = catalogue.parse([
    { repository: url, m: theme, category: "Themes", hash: digest(bytes) },
  ])
  assert.throws(() => catalogue.parse([entry, entry]))
  await downloadRelease(entry, async (path) => {
    assert.equal(path, url + "/releases/download/v1.0.0/plugin.zip")
    return bytes
  })
  await assert.rejects(
    downloadRelease({ ...entry, hash: "0".repeat(64) }, async () => bytes),
    /mismatch/,
  )
  await assert.rejects(
    downloadRelease(
      { ...entry, m: { ...entry.m, name: "Other" } },
      async () => bytes,
    ),
    /mismatch/,
  )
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

test("plugin presentation metadata validates native views and preferences", () => {
  const presentation = {
    title: "Board",
    scope: "note",
    icon: "board",
  }
  assert.deepEqual(
    manifest.parse({ ...theme, presentation }).presentation,
    presentation,
  )
  for (const invalid of [
    { scope: "admin" },
    { icon: "<script>" },
    { style: "color:red" },
  ]) {
    assert.throws(() => manifest.parse({ ...theme, presentation: invalid }))
  }
})