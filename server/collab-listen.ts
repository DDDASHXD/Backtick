import { startJobs } from "../lib/plugins/jobs"
import { startReminders } from "../lib/server/todo-reminders"
import { DEFAULT_COLLAB_DEV_PORT } from "../lib/collab/config"
import { createCollabServer } from "../lib/collab/server"

const port = Number(process.env.COLLAB_PORT || DEFAULT_COLLAB_DEV_PORT)
// Bind on all interfaces so Docker port publishing can reach the server.
const hostname = process.env.COLLAB_HOSTNAME || "0.0.0.0"
const main = async () => {
  const collab = await createCollabServer()
  await collab.listen(port, hostname)
  startReminders()
  void startJobs().catch(() => console.error("Plugin scheduler unavailable"))
  console.info(`[collab] listening on ${hostname}:${port}`)
}

main().catch((error) => {
  console.error("[collab] failed to start", error)
  process.exit(1)
})
