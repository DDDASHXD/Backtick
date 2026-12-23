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
test("document manifests validate unique ids and dual entries", () => {
  const pkg = JSON.parse(readFileSync("example/manifest.json"))
  const type = { id: "record", label: "Record" }
  Object.assign(pkg, {
    scopes: ["instance"],
    documents: [type],
    server: true,
    client: true,
  })
  assert.deepEqual(manifest.parse(pkg).documents, [type])
  assert.equal(
    manifest.safeParse({ ...pkg, documents: [type, type] }).success,
    false,
  )
  assert.equal(manifest.safeParse({ ...pkg, client: false }).success, false)
})
import { spawn } from "node:child_process"
import { mkdtempSync, writeFileSync, rmSync, mkdirSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { once } from "node:events"
import { unzipSync, strFromU8 } from "fflate"

test(
  "watch rebuilds the archive after a source edit",
  { timeout: 20000 },
  async (t) => {
    const dir = mkdtempSync(join(tmpdir(), "sdk-watch-"))
    mkdirSync(join(dir, "src"))
    writeFileSync(
      join(dir, "manifest.json"),
      readFileSync("example/manifest.json"),
    )
    const source = join(dir, "src/main.ts")
    writeFileSync(source, 'console.log("first")')
    const child = spawn(
      process.execPath,
      [join(process.cwd(), "pack.mjs"), "--watch"],
      { cwd: dir, stdio: ["ignore", "pipe", "inherit"] },
    )
    t.after(async () => {
      if (child.exitCode === null) {
        const exited = once(child, "exit")
        child.kill()
        await exited
      }
      rmSync(dir, { recursive: true, force: true })
    })
    const bundle = () =>
      strFromU8(unzipSync(readFileSync(join(dir, "plugin.zip")))["main.js"])
    await once(child.stdout, "data")
    assert.match(bundle(), /first/)
    writeFileSync(source, 'console.log("second")')
    await once(child.stdout, "data")
    assert.match(bundle(), /second/)
  },
)

test("native clients resolve UI from Backtick at runtime", async () => {
  const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = await import("node:fs")
  const { tmpdir } = await import("node:os")
  const { join, resolve } = await import("node:path")
  const { execFileSync } = await import("node:child_process")
  const { unzipSync, strFromU8 } = await import("fflate")
  const cwd = mkdtempSync(join(tmpdir(), "backtick-host-ui-"))
  try {
    mkdirSync(join(cwd, "src"))
    const pkg = JSON.parse(readFileSync("example/manifest.json"))
    delete pkg.view
    pkg.client = true
    writeFileSync(join(cwd, "manifest.json"), JSON.stringify(pkg))
    writeFileSync(join(cwd, "src/client.tsx"), 'import { Input } from "@backticknotes/plugin-sdk/host-ui"; export default () => Input')
    execFileSync(process.execPath, [resolve("pack.mjs")], { cwd })
    const code = strFromU8(unzipSync(readFileSync(join(cwd, "plugin.zip")))["client.js"])
    for (const Input of [function Original(){}, function Updated(){}]) {
      const mod = { exports: {} }
      Function("module", "exports", "require", code)(mod, mod.exports, id => {
        assert.equal(id, "@backticknotes/plugin-sdk/host-ui")
        return { Input }
      })
      assert.equal(mod.exports.default(), Input)
    }
  } finally {
    rmSync(cwd, { recursive: true, force: true })
  }
})
test("note views expose the host comment controller when available", () => {
  const prior = globalThis.__backtick
  try {
    globalThis.__backtick = {}
    assert.equal(app.comments, undefined)
    const comments = { open() {} }
    globalThis.__backtick.comments = comments
    assert.equal(app.comments, comments)
  } finally {
    globalThis.__backtick = prior
  }
})

test("host views use the host React runtime and UI in both entry points", async t => {
  const dir = mkdtempSync(join(tmpdir(), "sdk-host-view-"))
  t.after(() => rmSync(dir, {recursive:true,force:true}))
  mkdirSync(join(dir,"src"))
  const pkg=JSON.parse(readFileSync("example/manifest.json"))
  pkg.settings=[{scope:"personal",custom:true,fields:[{name:"title",label:"Title",type:"text"}]}]
  writeFileSync(join(dir,"manifest.json"), JSON.stringify(pkg))
  for (const entry of ["main","settings"]) {
    writeFileSync(join(dir,"src",entry+".host.tsx"),
      'import { SettingsGroup } from "@backticknotes/plugin-sdk/host-ui"; export default function View(){return <SettingsGroup title="Example">Hello</SettingsGroup>}')
  }
  const child=spawn(process.execPath,[join(process.cwd(),"pack.mjs")],{cwd:dir,stdio:"inherit"})
  assert.equal((await once(child,"exit"))[0],0)
  const files=unzipSync(readFileSync(join(dir,"plugin.zip")))
  for(const entry of ["main","settings"]){
    let result
    Function("__backtick",strFromU8(files[entry+".js"]))({
      renderHost(load){
        const mod={exports:{}}
        load(mod,mod.exports,id=>{
          if(id==="react/jsx-runtime")return {jsx:(component,props)=>component(props)}
          assert.equal(id,"@backticknotes/plugin-sdk/host-ui")
          return {SettingsGroup:props=>props.title}
        })
        result=mod.exports.default()
      }
    })
    assert.equal(result,"Example")
  }
})
