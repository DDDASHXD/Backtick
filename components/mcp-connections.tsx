"use client"

import { useState, useTransition } from "react"
import { McpPermissions } from "@/components/mcp-permissions"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { FrameDescription, FrameHeader, FramePanel, FrameTitle } from "@/components/ui/frame"
import { NOTES_WRITE } from "@/lib/mcp/scopes"
import { manageMcpConnection } from "@/lib/server/oauth-actions"
import type { consentWorkspaces, listMcpConnections } from "@/lib/server/oauth"

type Props = {
  connections: Awaited<ReturnType<typeof listMcpConnections>>
  options: Awaited<ReturnType<typeof consentWorkspaces>>
}

const appName = (clientId: string) => {
  try {
    const url = new URL(clientId)
    if (url.protocol !== "https:") return clientId
    switch (url.hostname) {
      case "chatgpt.com": return "ChatGPT"
      case "claude.ai": return "Claude"
      case "cursor.com": return "Cursor"
      default: return url.host
    }
  } catch {
    return clientId
  }
}

export const McpConnections = ({ connections, options }: Props) => (
  <>
    <FrameHeader>
      <FrameTitle role="heading" aria-level={3}>Connected apps</FrameTitle>
      <FrameDescription>Choose what each app can do and which workspaces it can access.</FrameDescription>
    </FrameHeader>
    {!connections.length && (
      <FramePanel className="bg-card p-4 text-sm text-muted-foreground">No connected apps.</FramePanel>
    )}
    {connections.map((connection, index) => (
      <Connection key={connection.id} connection={connection} options={options} latest={index === 0} />
    ))}
  </>
)

const Connection = ({ connection, options, latest }: {
  latest: boolean
  connection: Props["connections"][number]
  options: Props["options"]
}) => {
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const { id, clientId, scopes, workspaceIds, connectedAt, lastUsedAt } = connection
  const name = appName(clientId)
  const write = scopes.includes(NOTES_WRITE)
  const selected = options.filter(({ id }) => workspaceIds.includes(id))
  const save = (form: FormData) => {
    setError(null)
    startTransition(async () => {
      try {
        const message = await manageMcpConnection(form)
        if (message) setError(message)
        else setOpen(false)
      } catch {
        setError("Could not update this connection. Try again.")
      }
    })
  }

  return (
    <FramePanel className="min-w-0 bg-card p-3 text-sm sm:p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="wrap-anywhere font-semibold" title={clientId}>{name}</h4>
        {lastUsedAt ? (
          <Badge variant={latest ? "default" : "secondary"} className="h-auto max-w-full flex-wrap whitespace-normal">
            {latest ? "Most recently used" : "Last used"}
            <time dateTime={lastUsedAt}>{lastUsedAt.slice(0, 19).replace("T", " ")} UTC</time>
          </Badge>
        ) : (
          <Badge variant="outline" className="text-muted-foreground">No recorded use</Badge>
        )}
      </div>
      <p className="mt-1 wrap-anywhere text-muted-foreground">
        {write ? "Read and write" : "Read only"} · {selected.map(({ name }) => name).join(", ") || "No available workspaces"}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">
        Connected <time dateTime={connectedAt}>{connectedAt.slice(0, 16).replace("T", " ")} UTC</time>
      </p>
      <Dialog open={open} onOpenChange={(next) => {
        if (pending) return
        setError(null)
        setOpen(next)
      }}>
        <DialogTrigger render={<Button className="mt-4" variant="outline" size="sm" />}>
          Change permissions
        </DialogTrigger>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
          <DialogHeader className="min-w-0 pe-7">
            <DialogTitle className="wrap-anywhere">{name} permissions</DialogTitle>
            <DialogDescription className="wrap-anywhere">{clientId}</DialogDescription>
          </DialogHeader>
          <form className="grid min-w-0 gap-4" onSubmit={(event) => {
            event.preventDefault()
            save(new FormData(event.currentTarget))
          }}>
            <input type="hidden" name="connection_id" value={id} />
            <McpPermissions write={write} />
            <fieldset className="min-w-0">
              <legend className="mb-2 font-medium">Workspaces</legend>
              <div className="max-h-56 divide-y overflow-y-auto rounded-xl border">
                {!options.length && <p className="p-3 text-muted-foreground">No available workspaces.</p>}
                {options.map(({ id, name, slug }) => (
                  <label key={id} className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-muted">
                    <input type="checkbox" className="size-4 shrink-0 accent-primary"
                      name="workspace_id" value={id} defaultChecked={workspaceIds.includes(id)} />
                    <span className="wrap-anywhere">
                      {name}
                      <span className="block text-xs text-muted-foreground">/w/{slug}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            {error && <p role="alert" className="text-destructive">{error}</p>}
            <div className="flex flex-wrap items-center gap-2 border-t pt-4">
              <Button type="button" variant="ghost" className="me-auto text-destructive" disabled={pending}
                onClick={() => {
                  if (!window.confirm(`Disconnect ${name} from all its workspaces?`)) return
                  const form = new FormData()
                  form.set("connection_id", id)
                  form.set("decision", "remove")
                  save(form)
                }}>
                Disconnect
              </Button>
              <DialogClose render={<Button type="button" variant="outline" disabled={pending} />}>
                Cancel
              </DialogClose>
              <Button type="submit" disabled={pending || !options.length}>Save changes</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </FramePanel>
  )
}
