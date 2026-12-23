import { startSearchIndex } from "./search-index"
import {startMentions} from "../lib/server/mentions"
import { initialize, resetProviderState } from "../lib/plugins/boot"
import { service } from "../lib/plugins/native-server"
import { getDb, notes } from "../lib/db"
import { safe } from "../lib/plugins/store"
import { startJobs } from "../lib/plugins/jobs"
import { startReminders } from "../lib/server/todo-reminders"
import { DEFAULT_COLLAB_DEV_PORT } from "../lib/collab/config"
import { createCollabServer } from "../lib/collab/server"

const port = Number(process.env.COLLAB_PORT || DEFAULT_COLLAB_DEV_PORT)
// Bind on all interfaces so Docker port publishing can reach the server.
const hostname = process.env.COLLAB_HOSTNAME || "0.0.0.0"
const main = async () => {
  const ready = await initialize("collaboration")
  const provider = await service("collaboration")
  const choice = await (
    await getDb()
  )
    .collection("extensionChoices")
    .findOne({ scope: "instance", name: "collaboration" })
  await resetProviderState(safe() ? "" : (choice?.plugin ?? ""))
  const collab = provider
    ? await provider({ notes, createCollabServer })
    : await createCollabServer()
  const state = (await getDb()).collection("pluginConfig")
  await state.updateOne(
    { type: "collaboration" },
    { $set: { writing: true } },
    { upsert: true },
  )
  await collab.listen(port, hostname)
  await ready?.()
  const shutdown = async () => {
    await collab.destroy()
    await state.updateOne(
      { type: "collaboration" },
      { $set: { writing: false } },
    )
    process.exit(0)
  }
  process.once("SIGTERM", shutdown)
  process.once("SIGINT", shutdown)
  void startSearchIndex(await notes()).catch((error) => {
    console.error("Search index unavailable", error)
    process.exit(1)
  })
  startReminders()
  startMentions(collab.flushLiveNote)
  void startJobs().catch(() => console.error("Plugin scheduler unavailable"))
  console.info(`[collab] listening on ${hostname}:${port}`)
}

main().catch((error) => {
  console.error("[collab] failed to start", error)
  process.exit(1)
})
