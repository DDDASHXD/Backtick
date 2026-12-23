"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"

import {
  SettingsGroup,
  SettingsPage,
  SettingsRow,
} from "@/components/settings-layout"
import { Frame, FrameHeader, FrameTitle, FrameDescription, FramePanel } from "@/components/ui/frame"
import { McpConnections } from "@/components/mcp-connections"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { NOTES_READ, NOTES_WRITE, scopeLabels } from "@/lib/mcp/scopes"
import type { PublicApiToken } from "@/lib/server/api-tokens"
import type { PublicWebhook, PublicWebhookDelivery } from "@/lib/server/webhooks"
import {
  createDeveloperApiToken,
  createDeveloperWebhook,
  deleteDeveloperWebhook,
  loadDeveloperWebhookDeliveries,
  pingDeveloperWebhook,
  revokeDeveloperApiToken,
  updateDeveloperWebhook,
} from "@/lib/server/mutations"

export type DeveloperWorkspaceOption = {
  slug: string
  name: string
  role: string
  folders: { id: string; name: string; parentId: string | null }[]
}

export const DeveloperSettings = ({
  tokens,
  webhooks,
  workspaces,
  mcpUrl,
  mcpAccess,
}: {
  tokens: PublicApiToken[]
  webhooks: PublicWebhook[]
  workspaces: DeveloperWorkspaceOption[]
  mcpAccess: React.ComponentProps<typeof McpConnections>
  mcpUrl: string
}) => {
  const router = useRouter()
  const [tokenError, setTokenError] = React.useState<string | null>(null)
  const [createdToken, setCreatedToken] = React.useState<string | null>(null)
  const [tokenPending, setTokenPending] = React.useState(false)
  const [readScope, setReadScope] = React.useState(true)
  const [writeScope, setWriteScope] = React.useState(true)

  const [webhookError, setWebhookError] = React.useState<string | null>(null)
  const [createdSecret, setCreatedSecret] = React.useState<string | null>(null)
  const [webhookPending, setWebhookPending] = React.useState(false)
  const [workspaceSlug, setWorkspaceSlug] = React.useState(workspaces[0]?.slug ?? "")
  const [folderId, setFolderId] = React.useState("workspace")
  const [deliveries, setDeliveries] = React.useState<Record<string, PublicWebhookDelivery[]>>({})
  const [deliveryPending, setDeliveryPending] = React.useState<string | null>(null)

  const selectedWorkspace = workspaces.find((row) => row.slug === workspaceSlug) ?? null

  return (
    <SettingsPage
      title="Developer"
      description="API tokens, webhooks, and MCP access for scripts and integrations."
    >
      <SettingsGroup
        title="API tokens"
        description="Bearer tokens for the HTTP API and MCP. Shown once when created; revoke anytime."
      >
        {createdToken ? (
          <div className="mb-4 rounded-xl border border-brand-accent/40 bg-muted/40 px-4 py-3 text-sm">
            <p className="font-medium">Copy this token now</p>
            <code className="mt-2 block break-all text-xs">{createdToken}</code>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={() => {
                void navigator.clipboard.writeText(createdToken)
              }}
            >
              Copy token
            </Button>
          </div>
        ) : null}

        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault()
            const form = event.currentTarget
            setTokenPending(true)
            setTokenError(null)
            setCreatedToken(null)
            const data = new FormData(form)
            if (readScope) data.append("scopes", NOTES_READ)
            if (writeScope) data.append("scopes", NOTES_WRITE)
            void createDeveloperApiToken(data)
              .then((result) => {
                if (!result.ok) {
                  setTokenError(result.error)
                  return
                }
                setCreatedToken(result.token)
                form.reset()
                setReadScope(true)
                setWriteScope(true)
                router.refresh()
              })
              .catch(() => setTokenError("Could not create the token."))
              .finally(() => setTokenPending(false))
          }}
        >
          <SettingsRow title="Name" htmlFor="token-name">
            <Input
              id="token-name"
              name="name"
              required
              maxLength={80}
              placeholder="CI deploy"
            />
          </SettingsRow>
          <SettingsRow title="Scopes" description="Write includes read.">
            <div className="flex flex-col gap-2">
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={readScope}
                  onCheckedChange={(value) => setReadScope(value === true)}
                />
                {scopeLabels[NOTES_READ]}
              </label>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={writeScope}
                  onCheckedChange={(value) => setWriteScope(value === true)}
                />
                {scopeLabels[NOTES_WRITE]}
              </label>
            </div>
          </SettingsRow>
          <SettingsRow
            title="Expires"
            htmlFor="token-expires"
            description="Leave blank for no expiry."
          >
            <Input
              id="token-expires"
              name="expiresInDays"
              type="number"
              min={1}
              max={3650}
              placeholder="Days"
            />
          </SettingsRow>
          {tokenError ? <p className="text-sm text-destructive">{tokenError}</p> : null}
          <Button
            type="submit"
            disabled={tokenPending || (!readScope && !writeScope)}
          >
            Create token
          </Button>
        </form>

        {tokens.length ? (
          <ul className="mt-4 divide-y rounded-xl border">
            {tokens.map((token) => (
              <li
                key={token.id}
                className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 text-sm">
                  <p className="font-medium">{token.name}</p>
                  <p className="text-muted-foreground">
                    {token.prefix}… · {token.scopes.join(", ")}
                    {token.expiresAt
                      ? ` · expires ${new Date(token.expiresAt).toLocaleDateString()}`
                      : " · no expiry"}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => {
                    void revokeDeveloperApiToken(token.id).then(() => router.refresh())
                  }}
                >
                  Revoke
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-sm text-muted-foreground">No active tokens.</p>
        )}
      </SettingsGroup>

      <SettingsGroup
        title="Webhooks"
        description="Signed HTTPS POSTs when notes or folders change. Scope is fixed after creation. Owners and admins only."
      >
        {createdSecret ? (
          <div className="mb-4 rounded-xl border border-brand-accent/40 bg-muted/40 px-4 py-3 text-sm">
            <p className="font-medium">Copy the signing secret now</p>
            <p className="mt-1 text-muted-foreground">
              Verify <code className="text-xs">X-Backtick-Signature</code> on
              every delivery.
            </p>
            <code className="mt-2 block break-all text-xs">{createdSecret}</code>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={() => {
                void navigator.clipboard.writeText(createdSecret)
              }}
            >
              Copy secret
            </Button>
          </div>
        ) : null}

        {workspaces.length ? (
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault()
              const form = event.currentTarget
              setWebhookPending(true)
              setWebhookError(null)
              setCreatedSecret(null)
              const data = new FormData(form)
              data.set("workspaceSlug", workspaceSlug)
              data.set("folderId", folderId)
              void createDeveloperWebhook(data)
                .then((result) => {
                  if (!result.ok) {
                    setWebhookError(result.error)
                    return
                  }
                  setCreatedSecret(result.secret)
                  form.reset()
                  router.refresh()
                })
                .catch(() => setWebhookError("Could not create the webhook."))
                .finally(() => setWebhookPending(false))
            }}
          >
            <SettingsRow title="Workspace">
              <Select
                value={workspaceSlug || null}
                onValueChange={(value) => {
                  if (value && value !== workspaceSlug) {
                    setWorkspaceSlug(value)
                    setFolderId("workspace")
                  }
                }}
              >
                <SelectTrigger className="w-full" aria-label="Webhook workspace">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {workspaces.map((workspace) => (
                    <SelectItem key={workspace.slug} value={workspace.slug}>
                      {workspace.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </SettingsRow>
            <SettingsRow
              title="Scope"
              description="Entire workspace, or one folder and its subfolders."
            >
              <Select
                value={folderId}
                onValueChange={(value) => {
                  if (value) setFolderId(value)
                }}
              >
                <SelectTrigger className="w-full" aria-label="Webhook scope">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="workspace">Entire workspace</SelectItem>
                  {(selectedWorkspace?.folders ?? []).map((folder) => (
                    <SelectItem key={folder.id} value={folder.id}>
                      {folder.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </SettingsRow>
            <SettingsRow title="Name" htmlFor="webhook-name">
              <Input
                id="webhook-name"
                name="name"
                required
                maxLength={80}
                placeholder="Shipping folder → CI"
              />
            </SettingsRow>
            <SettingsRow
              title="Payload URL"
              htmlFor="webhook-url"
              description="Public HTTPS endpoint you control. Do not paste Slack or Discord URLs directly."
            >
              <Input
                id="webhook-url"
                name="url"
                type="url"
                required
                placeholder="https://example.com/hooks/backtick"
              />
            </SettingsRow>
            {webhookError ? (
              <p className="text-sm text-destructive">{webhookError}</p>
            ) : null}
            <Button type="submit" disabled={webhookPending || !workspaceSlug}>
              Create webhook
            </Button>
          </form>
        ) : (
          <p className="text-sm text-muted-foreground">
            You need to be a workspace owner or admin to create webhooks.
          </p>
        )}

        {webhooks.length ? (
          <ul className="mt-4 space-y-3">
            {webhooks.map((hook) => (
              <li key={hook.id} className="rounded-xl border px-4 py-3 text-sm">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <p className="font-medium">
                      {hook.name}
                      {!hook.active ? (
                        <span className="ms-2 text-muted-foreground">(paused)</span>
                      ) : null}
                    </p>
                    <p className="break-all text-muted-foreground">{hook.url}</p>
                    <p className="mt-1 text-muted-foreground">
                      {hook.workspaceName}
                      {hook.folderName ? ` / ${hook.folderName}` : " (workspace)"}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={deliveryPending === hook.id}
                      onClick={() => {
                        setDeliveryPending(hook.id)
                        void pingDeveloperWebhook(hook.id)
                          .then((result) => {
                            if (!result.ok) {
                              setWebhookError(result.error)
                              return
                            }
                            return loadDeveloperWebhookDeliveries(hook.id)
                          })
                          .then((result) => {
                            if (result && result.ok) {
                              setDeliveries((prev) => ({
                                ...prev,
                                [hook.id]: result.deliveries,
                              }))
                            }
                          })
                          .finally(() => setDeliveryPending(null))
                      }}
                    >
                      Send test
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        const data = new FormData()
                        data.set("webhookId", hook.id)
                        data.set("active", hook.active ? "false" : "true")
                        void updateDeveloperWebhook(data).then(() => router.refresh())
                      }}
                    >
                      {hook.active ? "Pause" : "Resume"}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        void loadDeveloperWebhookDeliveries(hook.id).then((result) => {
                          if (!result.ok) {
                            setWebhookError(result.error)
                            return
                          }
                          setDeliveries((prev) => ({
                            ...prev,
                            [hook.id]: result.deliveries,
                          }))
                        })
                      }}
                    >
                      Deliveries
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      onClick={() => {
                        void deleteDeveloperWebhook(hook.id).then(() => router.refresh())
                      }}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
                {deliveries[hook.id]?.length ? (
                  <ul className="mt-3 divide-y rounded-lg border bg-muted/30">
                    {deliveries[hook.id].map((delivery) => (
                      <li
                        key={delivery.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                      >
                        <span>
                          {delivery.eventType}
                          {delivery.success
                            ? ` · ${delivery.statusCode ?? "ok"}`
                            : ` · failed${delivery.statusCode ? ` (${delivery.statusCode})` : ""}`}
                          {delivery.error ? ` · ${delivery.error}` : ""}
                        </span>
                        <span className="text-muted-foreground">
                          {new Date(delivery.createdAt).toLocaleString()} ·{" "}
                          {delivery.durationMs}ms
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-sm text-muted-foreground">No webhooks yet.</p>
        )}
      </SettingsGroup>

      <Frame className="bg-settings-navigation">
        <FrameHeader>
          <FrameTitle role="heading" aria-level={2}>MCP</FrameTitle>
          <FrameDescription>
            Connect ChatGPT, Cursor or another MCP client using OAuth or an API token.
          </FrameDescription>
        </FrameHeader>
        <FramePanel className="min-w-0 bg-card p-3 sm:p-4">
          <SettingsRow title="Server URL">
            <code className="block break-all rounded-lg border bg-muted/40 px-3 py-2 text-xs">
              {mcpUrl}
            </code>
          </SettingsRow>
          <div className="space-y-1 pt-3 text-sm text-muted-foreground">
            <p>For OAuth, paste the server URL into your MCP client and sign in to Backtick.</p>
            <p>
              For local stdio, run <code className="text-xs">npm run mcp</code> with{" "}
              <code className="text-xs">BACKTICK_API_TOKEN</code>. See{" "}
              <code className="text-xs">.cursor/mcp.json.example</code>.
            </p>
          </div>
        </FramePanel>
        <McpConnections {...mcpAccess} />
      </Frame>
      <SettingsGroup title="Plugin development">
        <SettingsRow title="Backtick UI" description="Try the components available to plugins and copy their imports.">
          <Button variant="outline" nativeButton={false} render={<Link href="/ui" />}>
            Browse components
          </Button>
        </SettingsRow>
      </SettingsGroup>
    </SettingsPage>
  )
}
