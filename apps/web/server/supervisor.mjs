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
// NextURL normalizes 127.0.0.1 to localhost. Match it so public plugin
// rewrites stay internal, and bind IPv4 first for the gateway at 127.0.0.1.
launch(["--dns-result-order=ipv4first", "server.js"], {
  PORT: "3001",
  HOSTNAME: "localhost",
})
launch(["--import", "tsx", "server/collab-listen.ts"])
launch(["--import", "tsx", "server/gateway.ts"])
