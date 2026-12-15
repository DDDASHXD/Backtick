import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  randomUUID,
} from "node:crypto"
import { ObjectId } from "mongodb"
import { z } from "zod"
import { sessionSecret } from "../cookie"
import { getDb } from "../db"
import { check, load, request } from "./packages"
import { plugins, safe, table } from "./store"
import { key } from "./manifest"
type Connection = {
  _id: string
  plugin: string
  workspace: string
  owner: string
  hash: string
  secret: string
  next: Date
  minutes: number
  events: string[]
  paused: boolean
}
const connections = async () =>
  (await getDb()).collection<Connection>("pluginConnections")
const secretKey = () =>
  createHash("sha256")
    .update("plugin-credential:" + sessionSecret())
    .digest()
function seal(value: string) {
  const iv = randomBytes(12),
    c = createCipheriv("aes-256-gcm", secretKey(), iv)
  return Buffer.concat([
    iv,
    c.update(value),
    c.final(),
    c.getAuthTag(),
  ]).toString("base64")
}
function open(value: string) {
  const b = Buffer.from(value, "base64"),
    c = createDecipheriv("aes-256-gcm", secretKey(), b.subarray(0, 12))
  c.setAuthTag(b.subarray(-16))
  return Buffer.concat([c.update(b.subarray(12, -16)), c.final()]).toString()
}
export async function connect(
  plugin: string,
  hash: string,
  workspace: string,
  owner: string,
  enable: boolean,
  token: string,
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
    secret: seal(token),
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
export async function emitPluginEvent(workspace: string, event: string) {
  if (safe() || !process.env.PLUGIN_RUNNER) return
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
      (await db
        .collection("pluginGrants")
        .findOne({ workspace, plugin, hash, active: true })),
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
  if (jobs.endpoint) {
    await authorize(job)
    const token = open(c.secret)
    const bytes = await request(
      jobs.endpoint,
      jobs.endpoint === process.env.PLUGIN_ALLOWED_ENDPOINT,
      {
        "Idempotency-Key": job._id,
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
    )
    check(bytes.length < 256000)
    response = JSON.parse(bytes.toString())
  }
  const res = await fetch(process.env.PLUGIN_RUNNER + "/run", {
    method: "POST",
    body: JSON.stringify({
      code: background,
      input: { id: job._id, event: job.event, response },
    }),
    signal: AbortSignal.timeout(4000),
    redirect: "error",
  })
  check(res.ok)
  const rows = result.parse(await res.json())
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
  if (safe() || !process.env.PLUGIN_RUNNER) return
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
  if (!process.env.PLUGIN_RUNNER || safe()) return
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
