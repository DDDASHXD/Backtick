import { test } from "node:test"
import assert from "node:assert/strict"
import { MongoClient, ObjectId } from "mongodb"

test("index lifecycle, workspace scope, permission changes and Unicode excerpts", async () => {
  assert.ok(process.env.MONGODB_URI && process.env.MEILI_HOST && process.env.MEILI_MASTER_KEY)
  process.env.MEILI_INDEX = "test_" + new ObjectId()
  const { configureIndex, createSync } = await import("../server/search-index.ts")
  const { searchNotes, indexPath, submit, meili } = await import("../lib/server/meili.ts")
  const mongo = new MongoClient(process.env.MONGODB_URI)
  const collection = mongo.db().collection(process.env.MEILI_INDEX)
  const workspaceId = new ObjectId(),
    viewer = new ObjectId()
  const base = {
    workspaceId,
    createdBy: new ObjectId(),
    title: "Agenda",
    tags: ["projects"],
    revision: 1,
    updatedAt: new Date(),
    deletedAt: null,
    content: "📝 København café meeting agenda Import Media",
    readPermission: "workspace",
    writePermission: "owner",
  }
  const sync = createSync(collection)
  const search = (query, role = "member") =>
    searchNotes(collection, workspaceId, viewer, role, query)
  try {
    await configureIndex()
    const { insertedIds } = await collection.insertMany([
      base,
      { ...base, workspaceId: new ObjectId() },
      { ...base, readPermission: "owner" },
      { ...base, documentType: "test", documentSearch: "oranges" },
    ])
    const update = async (fields) =>
      collection.updateOne(
        { _id: insertedIds[0] },
        { $set: { ...fields, updatedAt: new Date() }, $inc: { revision: 1 } }
      )
    await sync()
    const hits = await search("cafe")
    assert.equal(hits.length, 1)
    assert.equal(hits[0].result.excerpt.match, "café")
    assert.equal((await search("mdi")).length, 1)
    assert.equal((await search("meetng")).length, 1)
    assert.equal((await search("meeting", "admin")).length, 2)
    assert.equal((await search("oranges")).length, 1)
    await update({ readPermission: "owner" })
    assert.equal((await search("meeting")).length, 0)
    await sync()
    await update({ readPermission: "workspace", content: "dragonfruit" })
    await sync()
    assert.equal((await search("dragon")).length, 1)
    await update({ deletedAt: new Date() })
    await sync()
    assert.equal((await search("dragon")).length, 0)
    await update({ deletedAt: null })
    await sync()
    assert.equal((await search("dragon")).length, 1)
    await collection.deleteOne({ _id: insertedIds[0] })
    await sync(true)
    assert.equal((await meili(indexPath() + "/stats")).numberOfDocuments, 3)
  } finally {
    await collection.drop().catch(() => {})
    await mongo.close()
    await submit(indexPath(), "DELETE")
  }
})
