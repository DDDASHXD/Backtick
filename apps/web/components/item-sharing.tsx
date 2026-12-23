"use client"

import { useRouter } from "next/navigation"
import * as React from "react"
import { toast } from "sonner"

import { sharing } from "@/lib/server/sharing"
import {
  WorkspaceInviteRecipient,
  emptyInviteRecipient,
} from "@/components/workspace-invite-recipient"
import { SharePanel, ShareDialog } from "./ui/sharing"
type Change = NonNullable<Parameters<typeof sharing>[2]>
export const ItemSharing = ({
  id,
  kind,
  replaceLegacy,
}: {
  id: string
  kind: "note" | "folder"
  replaceLegacy?: () => Promise<void>
}) => {
  const router = useRouter()
  const [state, setState] =
    React.useState<Awaited<ReturnType<typeof sharing>>>()
  const [recipient, setRecipient] = React.useState(emptyInviteRecipient)
  const [pending, setPending] = React.useState(false)
  React.useEffect(() => {
    let active = true
    void sharing(kind, id)
      .then((data) => {
        if (active) setState(data)
      })
      .catch(() => {
        if (active) setState(null)
      })
    return () => {
      active = false
    }
  }, [id, kind])
  const change = async (input: Change) => {
    setPending(true)
    try {
      if (!input.recipient && replaceLegacy && input.access !== "remove")
        await replaceLegacy()
      const result = await sharing(kind, id, input)
      if (!result) throw Error()
      setState(result)
      if (input.recipient) {
        setRecipient(emptyInviteRecipient)
        router.refresh()
      }
      toast.success(
        input.rotate
          ? "Old link revoked. Copy the new link to share it."
          : "Sharing updated.",
      )
    } catch {
      toast.error("Could not update sharing. Please try again.")
    } finally {
      setPending(false)
    }
  }
  if (!state)
    return (
      <p className="text-sm text-muted-foreground">
        {state === null ? "Sharing unavailable." : "Loading access…"}
      </p>
    )
  return (
    <SharePanel
      state={state}
      pending={pending}
      change={change}
      replaceLegacy={!!replaceLegacy}
      recipientId={recipient.person?.id}
      renderRecipient={(id) => (
        <WorkspaceInviteRecipient
          id={id}
          slug={null}
          value={recipient}
          onChange={setRecipient}
          disabled={pending}
        />
      )}
    />
  )
}

export const FolderSharing = ({
  folder,
  close,
}: {
  folder: { id: string; name: string } | null
  close: () => void
}) => (
  <ShareDialog
    open={!!folder}
    onOpenChange={(open) => {
      if (!open) close()
    }}
    kind="folder"
    title={folder?.name ?? ""}
  >
    {folder && <ItemSharing key={folder.id} id={folder.id} kind="folder" />}
  </ShareDialog>
)
