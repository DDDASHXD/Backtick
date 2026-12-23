"use client"

import { useRouter } from "next/navigation"
import * as React from "react"

import { HackmdImportForm } from "@/components/hackmd-import-form"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  initialWorkspaceSetup,
  notifyWorkspaceInvites,
  WorkspaceSetupFields,
  workspaceSetupInput,
} from "@/components/workspace-setup-fields"
import { createWorkspace } from "@/lib/server/mutations"

export const NewWorkspaceDialog = ({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) => {
  const [busy, setBusy] = React.useState(false)

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!busy) onOpenChange(next)
      }}
    >
      <DialogContent
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl"
        showCloseButton={!busy}
      >
        <DialogHeader className="pr-8">
          <DialogTitle>New workspace</DialogTitle>
          <DialogDescription>
            Create a team workspace or bring your folders and notes over from HackMD.
          </DialogDescription>
        </DialogHeader>
        {open ? (
          <NewWorkspaceOptions
            busy={busy}
            onBusyChange={setBusy}
            onClose={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

const NewWorkspaceOptions = ({
  busy,
  onBusyChange,
  onClose,
}: {
  busy: boolean
  onBusyChange: (busy: boolean) => void
  onClose: () => void
}) => {
  const router = useRouter()
  const [tab, setTab] = React.useState<"blank" | "hackmd">("blank")
  const [setup, setSetup] = React.useState(initialWorkspaceSetup)
  const [error, setError] = React.useState("")
  const navigate = (path: string) => {
    onClose()
    router.push(path)
  }
  const create = async () => {
    if (busy) return
    onBusyChange(true)
    setError("")
    try {
      const result = await createWorkspace(workspaceSetupInput(setup))
      if (!result.ok) {
        setError(result.error)
        return
      }
      notifyWorkspaceInvites(result.invitations)
      navigate(`/w/${result.slug}`)
    } catch {
      setError("Could not create the workspace. Try again.")
    } finally {
      onBusyChange(false)
    }
  }

  return (
    <Tabs
      value={tab}
      onValueChange={(value) => {
        if (!busy && (value === "blank" || value === "hackmd")) setTab(value)
      }}
      className="min-w-0 gap-4"
    >
      <TabsList className="h-9 w-full" aria-label="Workspace setup">
        <TabsTrigger value="blank" disabled={busy && tab !== "blank"}>
          Start from scratch
        </TabsTrigger>
        <TabsTrigger value="hackmd" disabled={busy && tab !== "hackmd"}>
          Import from HackMD
        </TabsTrigger>
      </TabsList>
      <TabsContent value="blank">
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            void create()
          }}
        >
          <WorkspaceSetupFields value={setup} onChange={setSetup} disabled={busy} />
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="submit" disabled={busy}>
              {busy ? "Creating…" : "Create workspace"}
            </Button>
          </DialogFooter>
        </form>
      </TabsContent>
      <TabsContent value="hackmd" keepMounted>
        <HackmdImportForm
          setup={setup}
          onSetupChange={setSetup}
          onBusyChange={onBusyChange}
          onClose={onClose}
          onNavigate={navigate}
        />
      </TabsContent>
    </Tabs>
  )
}
