"use client"

import { useActionState } from "react"
import { McpPermissions } from "@/components/mcp-permissions"
import { SettingsGroup } from "@/components/settings-layout"
import { Button } from "@/components/ui/button"
import { NOTES_WRITE } from "@/lib/mcp/scopes"
import { manageMcpConnection } from "@/lib/server/oauth-actions"
import type { consentWorkspaces, listMcpConnections } from "@/lib/server/oauth"

type Props = {
  connections: Awaited<ReturnType<typeof listMcpConnections>>
  options: Awaited<ReturnType<typeof consentWorkspaces>>
}

export const McpConnections = ({ connections, options }: Props) => (
  <SettingsGroup title="Connected MCP apps" description="Manage each OAuth connection separately. Changes apply on the next request.">
    {!connections.length && <p className="text-sm text-muted-foreground">No connected apps.</p>}
    {connections.map((connection) => (
      <Connection key={connection.id} connection={connection} options={options} />
    ))}
  </SettingsGroup>
)

const Connection = ({ connection, options }: {
  connection: Props["connections"][number]
  options: Props["options"]
}) => {
  const [message, action, pending] = useActionState(manageMcpConnection, "")
  const { id, clientId, scopes, workspaceIds, connectedAt } = connection
  const write = scopes.includes(NOTES_WRITE)
  const selected = options.filter(({ id }) => workspaceIds.includes(id))
  return (
    <details className="rounded-xl border p-4 text-sm">
      <summary className="cursor-pointer break-all font-medium">
        {clientId}
        <span className="mt-1 block break-normal font-normal text-muted-foreground">
          {write ? "Read and write" : "Read only"} · {selected.map(({ name }) => name).join(", ") || "No available workspaces"}
          <br />Connected {connectedAt.slice(0, 16).replace("T", " ")} UTC
        </span>
      </summary>
      <form action={action} className="mt-4 grid gap-4">
        <input type="hidden" name="connection_id" value={id} />
        <McpPermissions write={write} />
        <fieldset className="grid gap-2">
          <legend className="mb-2 font-medium">Workspaces</legend>
          {options.map(({ id, name, slug }) => (
            <label key={id} className="flex cursor-pointer items-center gap-2">
              <input type="checkbox" className="size-4 shrink-0 accent-primary"
                name="workspace_id" value={id} defaultChecked={workspaceIds.includes(id)} />
              <span className="break-all">{name} <span className="text-muted-foreground">/w/{slug}</span></span>
            </label>
          ))}
        </fieldset>
        <div className="flex flex-wrap justify-between gap-2">
          <Button type="submit" disabled={pending}>Save access</Button>
          <Button type="submit" variant="outline" className="text-destructive" disabled={pending}
            name="decision" value="remove"
            onClick={(event) => {
              if (!window.confirm("Disconnect this app from all its workspaces?")) event.preventDefault()
            }}>
            Disconnect
          </Button>
        </div>
        {message && <p role="status">{message}</p>}
      </form>
    </details>
  )
}
