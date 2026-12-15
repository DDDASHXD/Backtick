import { test } from "node:test"
import assert from "node:assert/strict"
import { ObjectId } from "mongodb"
import { zipSync, strToU8 } from "fflate"
import { getDb, getClient, type UserDoc } from "../lib/db"
import { admin, adminInput, cleanup, table } from "../lib/plugins/store"
import { input, workspaceApi } from "../lib/plugins/workspace"
import { tick, emitPluginEvent } from "../lib/plugins/jobs"
test(
  "plugin lifecycle, workspace isolation and runner recovery",
  {
    skip:
      !process.env.PLUGIN_RUNNER ||
      !process.env.MONGODB_URI?.includes("/bt_plugin_test?"),
  },
  async () => {
    const db = await getDb()
    assert.equal(db.databaseName, "bt_plugin_test")
    const workspaceId = new ObjectId(),
      workspace = workspaceId.toString()
    const [owner, member, outsider] = [0, 1, 2].map(
      () => ({ _id: new ObjectId(), role: "member" }) as UserDoc,
    )
    const id = "test.p" + workspace.slice(-12)
    const manage = (op: string, args: object = {}) =>
      admin(adminInput.parse({ op, id, ...args }))
    async function install(version: string) {
      const zip = Buffer.from(
        zipSync({
          "manifest.json": strToU8(
            JSON.stringify({
              version,
              apiVersion: 1,
              id,
              name: "Test",
              view: "Test",
              author: "Tests",
              license: "MIT",
              description: "Integration",
              permissions: ["storage", "files", "automation"],
              extensions: ["board"],
              collections: [{ name: "messages", indexes: ["channel"] }],
              jobs: { minutes: 1, events: ["note.created"] },
            }),
          ),
          "main.js": strToU8("void 0"),
          "background.js": strToU8(
            "({event})=>[{collection:'messages',data:{event}}]",
          ),
        }),
      ).toString("base64")
      const args = { source: "zip", zip }
      const { hash } = (await manage("review", args)) as { hash: string }
      await assert.rejects(manage("install", { ...args, hash: "incorrect" }))
      await manage("install", { ...args, hash })
      await manage("enable", { hash })
      return hash
    }
    try {
      await db
        .collection("users")
        .insertMany(
          [owner, member].map((u) => ({
            ...u,
            email: u._id + "@example.invalid",
          })),
        )
      await db
        .collection("memberships")
        .insertMany(
          [owner, member].map((u, i) => ({
            userId: u._id,
            workspaceId,
            role: i ? "member" : "owner",
          })),
        )
      const hash = await install("1.0.0")
      const api = (u: UserDoc, op: string, args: object = {}) =>
        workspaceApi(
          u,
          input.parse({
            op,
            plugin: id,
            workspace,
            hash,
            name: "messages",
            ...args,
          }),
        )
      await assert.rejects(api(member, "grant", { active: true }))
      await api(owner, "grant", { active: true })
      await assert.rejects(api(outsider, "find"))
      await assert.rejects(api(member, "find", { name: "users" }))
      await assert.rejects(
        api(member, "find", { workspace: new ObjectId().toString() }),
      )
      await api(member, "insert", {
        data: { channel: "general", text: "hello" },
      })
      assert.equal(((await api(owner, "find")) as unknown[]).length, 1)
      await api(owner, "saveFile", { name: "sample.board", content: "YWJj" })
      assert.equal(
        ((await api(owner, "files")) as { content: string }[])[0].content,
        "YWJj",
      )
      await api(member, "connectJob", { active: true })
      await api(owner, "connectJob", { active: true, shared: true })
      await tick()
      await tick()
      const messages = db.collection(table(id, "messages"))
      assert.equal(await messages.countDocuments({ "data.event": "timer" }), 2)
      await db.collection("memberships").deleteOne({ userId: member._id })
      await assert.rejects(api(member, "find"))
      await assert.rejects(api(member, "insert"))
      await emitPluginEvent(workspace, "note.created")
      await tick()
      await tick()
      assert.equal(
        await messages.countDocuments({ "data.event": "note.created" }),
        1,
      )
      const jobs = db.collection("pluginJobs")
      await jobs.updateOne(
        { workspace, event: "timer", done: true },
        { $set: { done: false, due: new Date(0) } },
      )
      await tick()
      assert.equal(await messages.countDocuments({ "data.event": "timer" }), 2)
      await manage("disable", { hash })
      await assert.rejects(api(owner, "find"))
      const update = await install("1.1.0")
      await assert.rejects(api(owner, "find", { hash: update }))
      await manage("rollback", { hash: update })
      await manage("enable", { hash })
      assert.ok(await api(owner, "find"))
      await manage("remove", { hash, purge: true })
      assert.equal(await messages.countDocuments(), 0)
    } finally {
      await cleanup(workspace)
      await db.collection("memberships").deleteMany({ workspaceId })
      await db
        .collection("users")
        .deleteMany({ _id: { $in: [member._id, owner._id] } })
      await getClient().close()
    }
  },
)
