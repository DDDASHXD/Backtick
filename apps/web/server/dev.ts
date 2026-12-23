import { existsSync } from "node:fs"
import { spawn } from "node:child_process"

import { DEFAULT_COLLAB_DEV_PORT } from "../lib/collab/config"
import { repoEnvPath } from "../lib/repo-root"

const envFile = repoEnvPath()
if (existsSync(envFile)) process.loadEnvFile(envFile)
else if (existsSync(".env")) process.loadEnvFile(".env")

const collabPort = process.env.COLLAB_PORT || String(DEFAULT_COLLAB_DEV_PORT)

const children = [
  spawn("pnpm", ["exec", "tsx", "server/collab-listen.ts"], {
    stdio: "inherit",
    env: {
      ...process.env,
      COLLAB_PORT: collabPort,
      COLLAB_HOSTNAME: process.env.COLLAB_HOSTNAME || "0.0.0.0",
    },
  }),
  spawn("pnpm", ["exec", "next", "dev", "--hostname", "0.0.0.0", "--port", process.env.PORT || "3000"], {
    stdio: "inherit",
    env: {
      ...process.env,
      NEXT_PUBLIC_COLLAB_WS_URL:
        process.env.NEXT_PUBLIC_COLLAB_WS_URL || `ws://127.0.0.1:${collabPort}/_collab`,
      COLLAB_INTERNAL_URL: process.env.COLLAB_INTERNAL_URL || `http://127.0.0.1:${collabPort}`,
    },
  }),
]

const shutdown = (signal: NodeJS.Signals) => {
  for (const child of children) child.kill(signal)
}

process.on("SIGINT", () => shutdown("SIGINT"))
process.on("SIGTERM", () => shutdown("SIGTERM"))

for (const child of children) {
  child.on("exit", (code) => {
    shutdown("SIGTERM")
    process.exit(code ?? 1)
  })
}
