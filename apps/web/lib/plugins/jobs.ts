import { host } from "./native-server"
import { randomUUID } from "node:crypto"
import { invoke } from "./config"
import { ObjectId } from "mongodb"
import { z } from "zod"
import { getDb } from "../db"
import { check, load } from "./packages"
import { plugins, safe, table } from "./store"
import { key } from "./manifest"
type Connection = {
  _id: string
  plugin: string
  workspace: string
  owner: string
  hash: string
  next: Date
  minutes: number
  events: string[]
  paused: boolean
}
const connections = async () =>
  (await getDb()).collection<Connection>("pluginConnections")
export async function connect(
  plugin: string,
  hash: string,
  workspace: string,
  owner: string,
  enable: boolean,
) {
  const col = await connections(),
    filter = { plugin, workspace, owner }
  await col.deleteMany(filter)
  if (!enable) return
  const p = await (
    await plugins()
  ).findOne({ _id: plugin, enabled: true, hash })
  check(p?.m.jobs)
  await col.insertOne({
    ...filter,
    _id: randomUUID(),
    hash,
    paused: false,
    minutes: p.m.jobs.minutes ?? 0,
    events: p.m.jobs.events,
    next: new Date(),
  })
}
type Job = {
  _id: string
  connection: string
  plugin: string
  workspace: string
  event: string
  attempts: number
  due: Date
  done?: boolean
  expires?: Date
}
const queue = async () => (await getDb()).collection<Job>("pluginJobs")
async function schedule(c: Connection, event: string, id: string) {
  await (
    await queue()
  ).updateOne(
    { _id: id },
    {
      $setOnInsert: {
        plugin: c.plugin,
        workspace: c.workspace,
        connection: c._id,
        event,
        attempts: 0,
        due: new Date(),
      },
    },
    { upsert: true },
  )
}
export async function emitPluginEvent(workspace: string, event: string, id?:string, actor?:string) {
  if (safe()) return
  host.hooks.run(event, { workspace, event, id, actor })
  for await (const c of (await connections()).find({
    workspace,
    events: event,
    paused: false,
  }))
    await schedule(c, event, randomUUID())
}
async function authorize(job: Job) {
  check(!safe())
  const db = await getDb()
  const c = await (
    await connections()
  ).findOne({ _id: job.connection, paused: false })
  check(c)
  const { plugin, hash, workspace, owner } = c
  const p = await (
    await plugins()
  ).findOne({ _id: plugin, enabled: true, hash })
  check(
    p?.m.jobs &&
      (p.m.scopes.includes("instance") ||
        (await db
          .collection("pluginGrants")
          .findOne({
            plugin,
            hash,
            active: true,
            $or:
              owner === "workspace"
                ? [{ workspace }]
                : [{ workspace }, { personal: owner }],
          }))),
  )
  if (owner !== "workspace") {
    const userId = new ObjectId(owner)
    if (
      !(await db
        .collection("memberships")
        .findOne({ userId, workspaceId: new ObjectId(workspace) })) ||
      !(await db
        .collection("users")
        .findOne({ _id: userId, disabled: { $ne: true } }))
    ) {
      await (
        await connections()
      ).updateOne({ _id: c._id }, { $set: { paused: true } })
      throw Error("Membership revoked")
    }
  }
  return { c, m: p.m, jobs: p.m.jobs }
}
const result = z
  .array(
    z.strictObject({
      collection: key,
      data: z.record(
        key,
        z.union([z.string().max(8000), z.boolean(), z.number()]),
      ),
    }),
  )
  .max(25)
async function run(job: Job) {
  const { c, m, jobs } = await authorize(job)
  const { background } = await load(c.hash)
  let response = null
  if (jobs.action) {
    await authorize(job)
    response = await invoke(
      { m, hash: c.hash },
      c.workspace,
      c.owner,
      jobs.action,
      undefined,
      job._id,
    )
  }
  const run = Function("return (" + background + "\n)")()
  const rows = result.parse(
    await run({ id: job._id, event: job.event, response }),
  )
  for (const [i, row] of rows.entries()) {
    check(m.collections.some((x) => x.name === row.collection))
    await authorize(job)
    const db = await getDb()
    await db
      .collection<{
        _id: string
        workspace: string
        author: string
        data: typeof row.data
        created: Date
      }>(table(c.plugin, row.collection))
      .updateOne(
        { _id: job._id + "-" + i },
        {
          $setOnInsert: {
            workspace: c.workspace,
            author: c.owner,
            data: row.data,
            created: new Date(),
          },
        },
        { upsert: true },
      )
  }
}
export async function tick() {
  if (safe()) return
  const col = await connections(),
    jobs = await queue()
  for await (const c of col
    .find({ minutes: { $gt: 0 }, paused: false, next: { $lte: new Date() } })
    .limit(30)) {
    await schedule(c, "timer", c._id + "-" + c.next.getTime())
    await col.updateOne(
      { _id: c._id, next: c.next },
      { $set: { next: new Date(Date.now() + c.minutes * 60000) } },
    )
  }
  const job = await jobs.findOneAndUpdate(
    { due: { $lte: new Date() }, done: { $ne: true } },
    { $set: { due: new Date(Date.now() + 60000) }, $inc: { attempts: 1 } },
    { returnDocument: "after" },
  )
  if (!job) return
  try {
    check(job.attempts <= 3)
    await run(job)
  } catch {
    await (
      await plugins()
    ).updateOne(
      { _id: job.plugin },
      {
        $push: {
          logs: {
            $each: [
              "Job failed or permission revoked · " +
                job.event +
                " · " +
                new Date().toISOString(),
            ],
            $slice: -40,
          },
        },
      },
    )
    if (job.attempts < 3) return
  }
  await jobs.updateOne(
    { _id: job._id },
    { $set: { done: true, expires: new Date(Date.now() + 86400000) } },
  )
}
export async function startJobs() {
  if (safe()) return
  const q = await queue()
  await q.createIndex({ expires: 1 }, { expireAfterSeconds: 0 })
  await q.createIndex({ done: 1, due: 1 })
  const loop = async () => {
    try {
      await tick()
    } catch {
      console.error("Plugin queue unavailable")
    } finally {
      setTimeout(loop, 2000).unref()
    }
  }
  await loop()
}
