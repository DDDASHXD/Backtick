import { McpServer } from "@modelcontextprotocol/server"
import { serveStdio } from "@modelcontextprotocol/server/stdio"

import { registerBacktickTools } from "@/lib/mcp/register"
import { verifyApiToken } from "@/lib/server/api-tokens"
import { setFallbackAuth } from "@/lib/server/request-user"

const loadEnvFile = async () => {
  try {
    const { readFile } = await import("node:fs/promises")
    const { repoEnvPath } = await import("../lib/repo-root")
    const raw = await readFile(repoEnvPath(), "utf8").catch(() => readFile(".env", "utf8"))
    for (const line of raw.split("\n")) {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith("#")) continue
      const eq = trimmed.indexOf("=")
      if (eq <= 0) continue
      const key = trimmed.slice(0, eq).trim()
      let value = trimmed.slice(eq + 1).trim()
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1)
      }
      if (!(key in process.env)) process.env[key] = value
    }
  } catch {
    // Optional .env for local stdio runs.
  }
}

const main = async () => {
  await loadEnvFile()
  const token = (process.env.BACKTICK_API_TOKEN ?? process.env.WHACKMD_API_TOKEN)?.trim()
  if (!token) {
    console.error("Set BACKTICK_API_TOKEN to a Backtick API token (Settings → Developer).")
    process.exit(1)
  }
  const auth = await verifyApiToken(token)
  if (!auth) {
    console.error("BACKTICK_API_TOKEN is invalid, expired, or revoked.")
    process.exit(1)
  }
  setFallbackAuth({ user: auth.user, scopes: auth.scopes })

  serveStdio(
    () => {
      const server = new McpServer({
        name: "backtick",
        version: "0.1.0",
      })
      registerBacktickTools(server)
      return server
    },
    {
      onerror: (error) => {
        console.error(error)
      },
    },
  )
}

void main()
