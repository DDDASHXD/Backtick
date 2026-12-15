"use client"

import { useExperimentals } from "@/components/experimentals"
import Link from "next/link"
import { useRouter } from "next/navigation"
import * as React from "react"
import { toast } from "sonner"

import { HackmdImportForm } from "@/components/hackmd-import-form"
import { IdentityImageSettings } from "@/components/identity-image-settings"
import { leaveWorkspace, removeWorkspace, renameWorkspace } from "@/lib/server/mutations"
import type { WorkspaceKind, WorkspaceRole } from "@/lib/types"
import {
  SettingsGroup,
  SettingsPage,
  SettingsRow,
} from "@/components/settings-layout"
import { Button, buttonVariants } from "@/components/ui/button"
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
  id,
  slug,
  name,
  kind,
  role,
  memberCount,
  logoUrl,
  bannerUrl,
  uploadsEnabled,
  imageUploadLimitMb,
}: {
  id: string
  slug: string
  name: string
  kind: WorkspaceKind
  role: WorkspaceRole
  memberCount: number
  logoUrl?: string
  bannerUrl?: string
  uploadsEnabled: boolean
  imageUploadLimitMb: number
}) => {
  const { workspaceBanner } = useExperimentals()
  const router = useRouter()
  const [workspaceName, setWorkspaceName] = React.useState(name)
  const [error, setError] = React.useState<string | null>(null)
  const [pending, setPending] = React.useState(false)
  const [confirmOpen, setConfirmOpen] = React.useState(false)
  const [importOpen, setImportOpen] = React.useState(false)
  const [importBusy, setImportBusy] = React.useState(false)
  const canRename = role === "owner" || role === "admin"
  const canLeave = role !== "owner"
  const actionLabel = canLeave ? "Leave workspace" : "Delete workspace"
  const actionDescription = canLeave
    ? "You’ll lose access to this workspace. Other members will keep their notes and folders."
    : `Deleting ${name} permanently removes its notes, folders, and invites.`

  return (
    <SettingsPage title="General" description={`Manage settings for ${name}.`}>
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
        <SettingsGroup
          title="Workspace details"
          description="Name, address, and access."
          footer={
            canRename ? (
              <div className="flex flex-wrap items-center justify-end gap-3">
                {error ? (
                  <p role="alert" className="text-sm text-destructive">
                    {error}
                  </p>
                ) : null}
                <Button
                  type="submit"
                  disabled={pending || workspaceName.trim() === name}
                >
                  {pending ? "Saving..." : "Save changes"}
                </Button>
              </div>
            ) : undefined
          }
          footerClassName="justify-end"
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
            <Input
              id="workspace-name"
              value={workspaceName}
              disabled={!canRename}
              onChange={(event) => setWorkspaceName(event.target.value)}
            />
            {!canRename && error ? (
              <p role="alert" className="mt-2 text-sm text-destructive">
                {error}
              </p>
            ) : null}
          </SettingsRow>
          <SettingsRow
            title="Workspace address"
            description="The path used to open this workspace."
          >
            <p className="text-sm wrap-anywhere">/w/{slug}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {kind === "personal" ? "Personal workspace" : "Team workspace"} ·
              Your role: {role}
            </p>
          </SettingsRow>
          <SettingsRow
            title="People"
            description={`${memberCount} ${memberCount === 1 ? "member" : "members"} in this workspace.`}
          >
            <Link
              href={`/w/${slug}/settings/members`}
              className={buttonVariants({ variant: "outline", size: "lg" })}
            >
              Manage members
            </Link>
          </SettingsRow>
        </SettingsGroup>
      </form>
      <IdentityImageSettings name={name} kind="workspace" ownerId={id} imageUrl={logoUrl}
        uploadsEnabled={uploadsEnabled} imageUploadLimitMb={imageUploadLimitMb} canEdit={canRename} />
      {workspaceBanner && (
        <IdentityImageSettings name={name} kind="banner" ownerId={id} imageUrl={bannerUrl}
          uploadsEnabled={uploadsEnabled} imageUploadLimitMb={imageUploadLimitMb} canEdit={canRename} />
      )}
      <SettingsGroup
        title="Import from HackMD"
        description="Add the folders and notes from a HackMD workspace without changing existing content."
      >
        {canRename ? (
          <Button
            variant="outline"
            size="lg"
            onClick={() => setImportOpen(true)}
          >
            Import or resume
          </Button>
        ) : (
          <p className="text-sm text-muted-foreground">
            Only owners and admins can import into this workspace.
          </p>
        )}
      </SettingsGroup>
      {(canLeave || kind === "team") && (
        <SettingsGroup
          title={canLeave ? "Membership" : "Danger zone"}
          description={actionDescription}
        >
          <Button
            variant="destructive"
            size="lg"
            onClick={() => setConfirmOpen(true)}
          >
            {actionLabel}
          </Button>
        </SettingsGroup>
      )}
      {canRename ? (
        <Dialog
          open={importOpen}
          onOpenChange={(open) => {
            if (importBusy) return
            setImportOpen(open)
            if (!open) router.refresh()
          }}
        >
          <DialogContent
            className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg"
            showCloseButton={!importBusy}
          >
            <DialogHeader className="pr-8">
              <DialogTitle>Import from HackMD</DialogTitle>
              <DialogDescription>
                Add folders and notes to {name}, or resume a pending import.
              </DialogDescription>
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
            <DialogTitle>{canLeave ? "Leave" : "Delete"} {name}?</DialogTitle>
            <DialogDescription>
              {actionDescription}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                setConfirmOpen(false)
                const action = canLeave ? leaveWorkspace : removeWorkspace
                void action(slug).then((result) => {
                  if (result && !result.ok) toast(result.error)
                })
              }}
            >
              {actionLabel}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SettingsPage>
  )
}
