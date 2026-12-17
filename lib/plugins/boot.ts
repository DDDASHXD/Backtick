import { getDb, notes } from "../db"
import { admin, adminInput, plugins, safe } from "./store"
import { load } from "./packages"

// Apply queued versions once before starting the HTTP and collaboration processes.
export async function prepare() {
  if (safe()) return
  const db = await getDb(),
    col = await plugins(),
    choices = db.collection("extensionChoices")
  const writer = await db
    .collection("pluginConfig")
    .findOne({ type: "collaboration" })
  if (writer?.writing) {
    const active = await choices.findOne({
      name: "collaboration",
      scope: "instance",
    })
    if (
      active?.pending !== undefined ||
      (active?.plugin &&
        (await col.findOne({
          _id: active.plugin,
          $or: [
            { pending: { $exists: true } },
            { pendingHash: { $exists: true } },
          ],
        })))
    ) {
      await choices.updateOne(
        { name: "collaboration", scope: "instance" },
        { $unset: { pending: 1 } },
      )
      if (active.plugin)
        await col.updateOne(
          { _id: active.plugin },
          {
            $unset: { pending: 1, pendingHash: 1 },
            $push: { logs: "Provider change cancelled after unclean shutdown" },
          },
        )
      console.error(
        "Collaboration change cancelled because the previous writer did not finish",
      )
    }
  }
  await choices.createIndex({ scope: 1, target: 1, name: 1 }, { unique: true })
  for (const p of await col
    .find({
      $or: [{ pending: { $exists: true } }, { pendingHash: { $exists: true } }],
    })
    .toArray()) {
    let hash = p.hash
    if (p.pendingHash) {
      const pkg = await load(p.pendingHash)
      if (pkg.m.id !== p._id) throw Error("Pending version mismatch")
      await col.updateOne(
        { _id: p._id, hash },
        {
          $set: { m: pkg.m, hash: pkg.hash, previous: hash },
          $unset: { pendingHash: 1 },
        },
      )
      hash = pkg.hash
    }
    if (p.pending)
      await admin(adminInput.parse({ op: p.pending, id: p._id, hash }), true)
    await col.updateOne({ _id: p._id }, { $unset: { pending: 1 } })
  }
  for (const name of ["collaboration", "authentication"]) {
    const filter = { name, scope: "instance" }
    const choice = await choices.findOne(filter)
    const id = choice?.pending ?? choice?.plugin
    const plugin = id
      ? await col.findOne({ _id: id, enabled: true, "m.replaces": name })
      : null
    if (choice)
      await choices.updateOne(filter, {
        $set: { plugin: plugin?._id ?? "" },
        $unset: { pending: 1 },
      })
  }
}
export async function initialize(role: "web" | "collaboration") {
  if (safe()) return
  const db = await getDb(),
    state = db.collection("extensionBoot")
  const previous = await state.findOneAndUpdate(
    { role },
    { $inc: { attempts: 1 } },
    { upsert: true, returnDocument: "after" },
  )
  if ((previous?.attempts ?? 0) > 2) {
    await (
      await plugins()
    ).updateMany(
      { enabled: true },
      {
        $set: { enabled: false },
        $push: {
          logs: "Disabled after repeated startup failures. Visit /api/extension-recovery.",
        },
      },
    )
    await db.collection("extensionChoices").deleteMany({ scope: "instance" })
  }
  const { host } = await import("./native-server")
  host.role = role
  await host.refresh()
  if (role === "web" && process.env.BACKTICK_EXTENSION_DIR) {
    const { localPlugin } = await import("./local")
    let hash = (await localPlugin())?.hash
    setInterval(async () => {
      try {
        const next = (await localPlugin())?.hash
        if (next !== hash) {
          await host.refresh()
          hash = next
        }
      } catch (error) {
        console.error("Local reload failed", error)
      }
    }, 1000).unref()
  }
  const ready = async () => {
    await state.updateOne({ role }, { $set: { attempts: 0 } })
  }
  return ready
}
export async function resetProviderState(id: string) {
  const db = await getDb(),
    config = db.collection("pluginConfig")
  const previous = await config.findOne({ type: "collaboration" })
  if ((previous?.provider ?? "") === id) return
  // Typed rooms may hold independent maps with no Markdown equivalent.
  await (
    await notes()
  ).updateMany(
    { yjsState: { $exists: true }, documentType: { $exists: false } },
    { $unset: { yjsState: "" } },
  )
  await config.updateOne(
    { type: "collaboration" },
    { $set: { provider: id } },
    { upsert: true },
  )
}
