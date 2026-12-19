// Run after a standalone production build with an empty disposable MongoDB and Meilisearch.
import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { once } from "node:events"
import { mkdtemp, writeFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { setTimeout as sleep } from "node:timers/promises"
import { MongoClient, ObjectId } from "mongodb"
import { zipSync, strToU8 } from "fflate"
import { encodeSession, SESSION_COOKIE } from "../lib/cookie.ts"

process.env.MEILI_INDEX = "test_" + new ObjectId()
const { configureIndex, createSync } = await import("../server/search-index.ts")
const { submit, indexPath } = await import("../lib/server/meili.ts")
const uri = process.env.MONGODB_URI
assert.ok(uri?.includes("/bt_document_test?"))
const mongo = new MongoClient(uri)
const db = mongo.db()
assert.equal(db.databaseName, "bt_document_test")
assert.deepEqual(await db.listCollections().toArray(), [])
const dir = await mkdtemp(join(tmpdir(), "bt-doc-test-"))
const port = process.env.TEST_PORT ?? "28458"
const origin = "http://127.0.0.1:" + port
const id = "test.documents"
const fixture = async (version) => {
  const m = {
    id,
    version,
    apiVersion: 3,
    scopes: ["instance"],
    client: true,
    server: true,
    name: "Fixture",
    author: "QA",
    license: "MIT",
    description: "",
    documents: [{ id: "entry", label: "Entry" }],
  }
  const server = `exports.default=api=>{
    api.document("entry",{
      create:({actor})=>({by:actor.id}),
      patch:({previous,data})=>({...previous,...data}),
      search:({data})=>"indexed-"+data.value,
      resolve:({note})=>({title:"Resolved "+note.title}),
      summary:({note})=>({title:"Listed "+note.title}),
      renderPublic:({surface,note})=>"Public-"+surface+"-"+note.documentData.value,
      export:({note})=>new Response("export-"+note.documentData.value)
    })
    api.route(async(req,user,{store,queries})=>{
      const {op,noteId}=await req.json()
      if(op==="create")return Response.json(await store.createNoteFor("qa",null,null,"test.documents:entry"))
      if(op==="search")return Response.json(await store.searchWorkspaceFor("qa","indexed-saved"))
      if(op==="read")return Response.json((await queries.getNoteForUser("qa",noteId)).note)
      if(op==="trash")return Response.json(await store.deleteNoteFor("qa",noteId))
      if(op==="restore")return Response.json(await store.restoreNoteFor("qa",noteId))
      return Response.json(api.manifest.version)
    })
  }`
  await writeFile(
    join(dir, "plugin.zip"),
    zipSync({
      "manifest.json": strToU8(JSON.stringify(m)),
      "server.js": strToU8(server),
      "client.js": strToU8("exports.default=()=>{}"),
    }),
  )
}
let child
try {
  const userId = new ObjectId(),
    workspaceId = new ObjectId(),
    sid = new ObjectId(),
    exp = Date.now() + 120000
  await db
    .collection("users")
    .insertOne({
      _id: userId,
      role: "admin",
      name: "QA",
      email: "qa@example.test",
    })
  await db
    .collection("sessions")
    .insertOne({ _id: sid, userId, expiresAt: new Date(exp) })
  await db
    .collection("workspaces")
    .insertOne({
      _id: workspaceId,
      ownerId: userId,
      kind: "personal",
      name: "QA",
      slug: "qa",
    })
  await db
    .collection("memberships")
    .insertOne({ userId, workspaceId, role: "owner" })
  const headers = {
    cookie:
      SESSION_COOKIE +
      "=" +
      encodeSession({ sid: sid.toString(), role: "admin", exp }),
    "x-backtick": "plugins",
    "content-type": "application/json",
  }
  await fixture("1.0.0")
  child = spawn(process.execPath, [".next/standalone/server.js"], {
    stdio: "inherit",
    env: {
      ...process.env,
      PORT: port,
      HOSTNAME: "127.0.0.1",
      APP_URL: origin,
      PLUGIN_DIR: dir,
      BACKTICK_EXTENSION_DIR: dir,
    },
  })
  for (let i = 0; i < 80; i++) {
    if (child.exitCode !== null) throw Error("Server failed")
    if (
      await fetch(origin + "/api/health")
        .then((r) => r.ok)
        .catch(() => false)
    )
      break
    await sleep(250)
  }
  async function call(op, noteId) {
    const res = await fetch(origin + "/api/extensions/" + id, {
      headers,
      method: "POST",
      body: JSON.stringify({ op, noteId }),
    })
    assert.equal(res.status, 200, op + " " + res.status)
    return res.json()
  }
  const created = await call("create")
  assert.equal(created.ok, true)
  const base = origin + "/api/notes/" + created.id
  const get = async () =>
    (await fetch(base + "/state?document", { headers })).json()
  const initial = await get()
  assert.equal(initial.documentData.by, userId.toString())
  const patch = (body) =>
    fetch(base, { headers, method: "PATCH", body: JSON.stringify(body) })
  const updated = await patch({
    revision: 1,
    documentData: { value: "saved" },
    title: "Example",
    tags: ["testing"],
    share: {
      slug: "sample",
      view: "view",
      read: "link",
      write: "owner",
      commentsEnabled: false,
    },
    publication: {
      status: "published",
      slug: "sample",
      topics: [],
      description: "",
      coverPath: null,
      commentsEnabled: false,
    },
  })
  assert.equal(updated.status, 200, await updated.text())
  assert.equal((await patch({ revision: 1, documentData: {} })).status, 409)
  assert.equal((await get()).documentData.value, "saved")
  assert.equal((await call("read", created.id)).title, "Resolved Example")
  await configureIndex()
  await createSync(db.collection("notes"))()
  assert.equal((await call("search")).notes[0].title, "Listed Example")
  assert.equal(
    await (await fetch(base + "/state?export", { headers })).text(),
    "export-saved",
  )
  for (const [path, surface] of [
    ["/s/sample", "share"],
    ["/p/sample", "publish"],
  ]) {
    const response = await fetch(origin + path)
    assert.equal(response.status, 200, path)
    assert.ok(
      (await response.text()).includes("Public-" + surface + "-saved"),
      surface,
    )
  }
  assert.equal(
    (await fetch(origin + "/w/qa/studio/page", { headers })).status,
    200,
  )
  assert.ok((await call("trash", created.id)).ok)
  assert.equal((await fetch(base + "/state", { headers })).status, 404)
  assert.ok((await call("restore", created.id)).ok)
  await fixture("1.0.1")
  await sleep(2500)
  assert.equal(await call("version"), "1.0.1")
  assert.equal((await get()).documentData.value, "saved")
  console.log(
    "Document lifecycle, public surfaces, workspace routes and local reload passed",
  )
} finally {
  if (child && child.exitCode === null) {
    const exited = once(child, "exit")
    child.kill()
    await exited
  }
  await mongo.close()
  await submit(indexPath(), "DELETE").catch(() => {})
  await rm(dir, { recursive: true, force: true })
}
