import assert from "node:assert/strict"
import { test } from "node:test"
import { ObjectId, Binary } from "mongodb"
import { zipSync, strToU8 } from "fflate"
import { admin, adminInput, plugins } from "../lib/plugins/store"
import { workspaceApi, input } from "../lib/plugins/workspace"
import { host, service } from "../lib/plugins/native-server"
import { prepare, initialize, resetProviderState } from "../lib/plugins/boot"
import { getDb, getClient, type UserDoc } from "../lib/db"
test(
  "native entries, explicit selection, restart, Markdown round trip and recovery",
  { skip: !process.env.MONGODB_URI?.includes("/bt_native_test?") },
  async () => {
    const db = await getDb()
    assert.equal(db.databaseName, "bt_native_test")
    const id = "test.native",
      workspaceId = new ObjectId(),
      workspace = workspaceId.toString()
    const user = { role: "admin", _id: new ObjectId() } as UserDoc
    const api = (op: string, fields = {}) =>
      workspaceApi(user, input.parse({ op, workspace, ...fields }))
    const manage = (op: string, fields = {}) =>
      admin(adminInput.parse({ op, id, ...fields }))
    try {
      await db
        .collection("memberships")
        .insertOne({ userId: user._id, role: "owner", workspaceId })
      const zip = Buffer.from(
        zipSync({
          "manifest.json": strToU8(
            JSON.stringify({
              id,
              apiVersion: 3,
              version: "1.0.0",
              author: "Tests",
              license: "MIT",
              description: "Fixture",
              name: "Provider",
              server: true,
              mounts: ["/fixture"],
              client: true,
              restart: true,
              scopes: ["instance"],
              replaces: ["authentication", "collaboration"],
            }),
          ),
          "client.js": strToU8(
            "exports.default=()=>{};exports.collaboration=()=>{}",
          ),
          "server.js": strToU8(
            'exports.default=({provide,route,publicRoute})=>{publicRoute((req,user,core)=>Response.json([req.url,user,typeof core.store.createNoteFor]));route(()=>Response.json({ok:true}));provide("authentication",()=>42);provide("collaboration",()=>123)}',
          ),
        }),
      ).toString("base64")
      const source = "zip"
      const { hash } = (await manage("review", { source, zip })) as {
        hash: string
      }
      await assert.rejects(manage("install", { source, zip, hash }))
      await manage("install", { source, zip, hash, acknowledged: true })
      await manage("enable", { hash })
      assert.equal(
        (await (await plugins()).findOne({ _id: id }))?.enabled,
        false,
      )
      await prepare()
      await host.refresh()
      const handler = host.entries.get(id)?.handler
      assert.ok(handler)
      const publicHandler = host.entries.get(id)?.publicHandler
      assert.ok(publicHandler)
      const req = new Request("http://localhost/fixture/a?q=1")
      assert.deepEqual(
        await (
          await publicHandler(req, null, { store: { createNoteFor() {} } })
        ).json(),
        [req.url, null, "function"],
      )
      assert.deepEqual(
        await (await handler(new Request("http://localhost"), user)).json(),
        { ok: true },
      )
      for (const name of ["authentication", "collaboration"]) {
        await api("choose", { scope: "instance", name, plugin: id })
        assert.equal(await service(name), undefined)
      }
      await db
        .collection("pluginConfig")
        .insertOne({ type: "collaboration", writing: true })
      await prepare()
      assert.equal(await service("collaboration"), undefined)
      await db
        .collection("pluginConfig")
        .updateOne({ type: "collaboration" }, { $set: { writing: false } })
      await api("choose", {
        scope: "instance",
        name: "collaboration",
        plugin: id,
      })
      await prepare()
      assert.equal((await service("authentication"))?.(), 42)
      assert.equal((await service("collaboration"))?.(), 123)
      const note = await db
        .collection("notes")
        .insertOne({ content: "# One", yjsState: new Binary() })
      await resetProviderState(id)
      assert.equal(
        (await db.collection("notes").findOne({ _id: note.insertedId }))
          ?.content,
        "# One",
      )
      await db
        .collection("notes")
        .updateOne(
          { _id: note.insertedId },
          { $set: { content: "# Two", yjsState: new Binary() } },
        )
      await resetProviderState("")
      const saved = await db
        .collection("notes")
        .findOne({ _id: note.insertedId })
      assert.equal(saved?.content, "# Two")
      assert.equal(saved?.yjsState, undefined)
      await initialize("web")
      await initialize("web")
      await initialize("web")
      assert.equal(host.entries.size, 0)
      assert.equal(await service("authentication"), undefined)
      await manage("remove", { hash })
    } finally {
      await db.dropDatabase()
      await getClient().close()
    }
  },
)
