import { spawn } from "node:child_process"

// Run as PID 1 so container shutdown reaches the collaboration writer.
process.setgroups([])
process.setgid("nodejs")
process.setuid("nextjs")
const children = new Set()
let stopping = false
function stop(code) {
  if (stopping) return
  stopping = true
  process.exitCode = code
  for (const child of children) child.kill("SIGTERM")
}
function launch(args, env = {}) {
  const child = spawn(process.execPath, args, {
    stdio: "inherit",
    env: { ...process.env, ...env },
  })
  children.add(child)
  child.once("exit", (code) => {
    children.delete(child)
    if (!stopping) stop(code || 1)
  })
}
process.on("SIGTERM", () => stop(0))
process.on("SIGINT", () => stop(0))
launch(["server.js"], { PORT: "3001", HOSTNAME: "127.0.0.1" })
launch(["--import", "tsx", "server/collab-listen.ts"])
launch(["--import", "tsx", "server/gateway.ts"])
