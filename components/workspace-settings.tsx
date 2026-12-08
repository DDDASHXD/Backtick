"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import * as React from "react"
import { toast } from "sonner"

import { HackmdImportForm } from "@/components/hackmd-import-form"
import { removeWorkspace, renameWorkspace } from "@/lib/server/mutations"
import type { WorkspaceKind, WorkspaceRole } from "@/lib/types"
import { SettingsPage, SettingsRow } from "@/components/settings-layout"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"

export const WorkspaceSettings = ({
  slug,
  name,
  kind,
  role,
  memberCount,
}: {
  slug: string
  name: string
  kind: WorkspaceKind
  role: WorkspaceRole
  memberCount: number
}) => {
  const router = useRouter()
  const [workspaceName, setWorkspaceName] = React.useState(name)
  const [error, setError] = React.useState<string | null>(null)
  const [pending, setPending] = React.useState(false)
  const [confirmOpen, setConfirmOpen] = React.useState(false)
  const [importOpen, setImportOpen] = React.useState(false)
  const [importBusy, setImportBusy] = React.useState(false)
  const canRename = role === "owner" || role === "admin"
  const canDelete = kind === "team" && role === "owner"

  return (
    <SettingsPage title="Workspace settings" description={`Manage ${name} and its members.`}>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (!canRename) return
          setPending(true)
          setError(null)
          void renameWorkspace(slug, workspaceName).then((result) => {
            setPending(false)
            if (!result.ok) {
              setError(result.error)
              return
            }
            toast("Workspace renamed.")
            router.refresh()
          })
        }}
      >
        <SettingsRow
          title="Name"
          htmlFor="workspace-name"
          description={
            canRename
              ? "The name shown in the workspace switcher."
              : "Only owners and admins can rename this workspace."
          }
        >
          <div className="grid gap-3 justify-items-start">
            <Input
              id="workspace-name"
              value={workspaceName}
              disabled={!canRename}
              onChange={(event) => setWorkspaceName(event.target.value)}
            />
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
            {canRename ? (
              <Button type="submit" size="lg" disabled={pending || workspaceName.trim() === name}>
                {pending ? "Saving..." : "Save"}
              </Button>
            ) : null}
          </div>
        </SettingsRow>
      </form>
      <SettingsRow title="Workspace address" description="The path used to open this workspace.">
        <p className="text-sm wrap-anywhere">/w/{slug}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {kind === "personal" ? "Personal workspace" : "Team workspace"} · Your role: {role}
        </p>
      </SettingsRow>
      <SettingsRow
        title="People"
        description={`${memberCount} ${memberCount === 1 ? "member" : "members"} in this workspace.`}
      >
        <Button
          variant="outline"
          size="lg"
          nativeButton={false}
          render={<Link href={`/w/${slug}/members`} />}
        >
          Manage members
        </Button>
      </SettingsRow>
      <SettingsRow
        title="Import from HackMD"
        description="Add the folders and notes from a HackMD workspace without changing existing content."
      >
        {canRename ? (
          <Button variant="outline" size="lg" onClick={() => setImportOpen(true)}>
            Import or resume
          </Button>
        ) : (
          <p className="text-sm text-muted-foreground">Only owners and admins can import into this workspace.</p>
        )}
      </SettingsRow>
      <SettingsRow
        title="Delete workspace"
        description={canDelete ? `Permanently deletes every note, folder, and invite in ${name}.` : undefined}
      >
        {canDelete ? (
          <Button variant="destructive" size="lg" onClick={() => setConfirmOpen(true)}>
            Delete workspace
          </Button>
        ) : (
          <p className="text-sm text-muted-foreground">
            {kind === "personal"
              ? "A personal workspace cannot be deleted."
              : "Only the owner can delete this workspace."}
          </p>
        )}
      </SettingsRow>
      {canRename ? (
        <Dialog open={importOpen} onOpenChange={(open) => {
          if (importBusy) return
          setImportOpen(open)
          if (!open) router.refresh()
        }}>
          <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg" showCloseButton={!importBusy}>
            <DialogHeader className="pr-8">
              <DialogTitle>Import from HackMD</DialogTitle>
              <DialogDescription>Add folders and notes to {name}, or resume a pending import.</DialogDescription>
            </DialogHeader>
            {importOpen ? (
              <HackmdImportForm
                slug={slug}
                workspaceName={name}
                onBusyChange={setImportBusy}
                onClose={() => {
                  setImportOpen(false)
                  router.refresh()
                }}
              />
            ) : null}
          </DialogContent>
        </Dialog>
      ) : null}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete {name}?</DialogTitle>
            <DialogDescription>Notes, folders, and invites in this workspace are removed.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                setConfirmOpen(false)
                void removeWorkspace(slug).then((result) => {
                  if (result && !result.ok) toast(result.error)
                })
              }}
            >
              Delete workspace
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SettingsPage>
  )
}
