import { AsyncLocalStorage } from "node:async_hooks"

import type { UserDoc } from "@/lib/db"
import type { McpScope } from "@/lib/mcp/scopes"

export type RequestAuth = {
  workspaceIds?: readonly string[]
  user: UserDoc
  scopes: readonly McpScope[]
}

const store = new AsyncLocalStorage<RequestAuth>()

let fallbackAuth: RequestAuth | null = null

export const getRequestAuth = () => store.getStore() ?? fallbackAuth

export const isStdioRequest = () => fallbackAuth !== null && !store.getStore()

/** Used by the stdio MCP process for the lifetime of the connection. */
export const setFallbackAuth = (auth: RequestAuth | null) => {
  fallbackAuth = auth
}

export const runAsUser = <T>(auth: RequestAuth, fn: () => T) => store.run(auth, fn)

export const canAccessWorkspace = (id: string) => {
  const auth = getRequestAuth()
  return auth?.workspaceIds === undefined || auth.workspaceIds.includes(id)
}
