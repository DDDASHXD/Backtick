export const NOTES_READ = "notes:read"
export const NOTES_WRITE = "notes:write"

export const MCP_SCOPES = [NOTES_READ, NOTES_WRITE] as const

export type McpScope = (typeof MCP_SCOPES)[number]

export const isMcpScope = (value: string): value is McpScope =>
  value === NOTES_READ || value === NOTES_WRITE

export const parseScopes = (value: string | null | undefined) => {
  if (!value?.trim()) return [...MCP_SCOPES]
  const scopes = new Set<McpScope>()
  for (const part of value.split(/[\s+]+/)) {
    if (isMcpScope(part)) scopes.add(part)
  }
  if (scopes.has(NOTES_WRITE)) scopes.add(NOTES_READ)
  return [...scopes]
}

export const hasScope = (granted: readonly string[], needed: McpScope) =>
  granted.includes(needed) || (needed === NOTES_READ && granted.includes(NOTES_WRITE))

export const scopeLabels: Record<McpScope, string> = {
  [NOTES_READ]: "Read workspaces and notes",
  [NOTES_WRITE]: "Create and edit notes and folders",
}

export const selectedScopes = (form: FormData): McpScope[] =>
  form.get("write") === NOTES_WRITE ? [...MCP_SCOPES] : [NOTES_READ]
