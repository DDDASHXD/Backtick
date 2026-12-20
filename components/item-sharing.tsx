"use client"

import { useRouter } from "next/navigation"
import * as React from "react"
import { toast } from "sonner"

import { sharing } from "@/lib/server/sharing"
import {
  WorkspaceInviteRecipient,
  emptyInviteRecipient,
} from "@/components/workspace-invite-recipient"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

type Change = NonNullable<Parameters<typeof sharing>[2]>
type PermissionValue = "read" | "write"

const permissionItems: { value: PermissionValue; label: string }[] = [
  { value: "read", label: "Can read" },
  { value: "write", label: "Can edit" },
]

const Permission = ({
  label,
  write,
  disabled,
  className,
  onChange,
}: {
  label: string
  write: boolean
  disabled?: boolean
  className?: string
  onChange: (write: boolean) => void
}) => (
  <Select<PermissionValue>
    items={permissionItems}
    value={write ? "write" : "read"}
    disabled={disabled}
    onValueChange={(value) => {
      if (value) onChange(value === "write")
    }}
  >
    <SelectTrigger aria-label={label} className={className}>
      <SelectValue />
    </SelectTrigger>
    <SelectContent alignItemWithTrigger={false}>
      {permissionItems.map(({ value, label: itemLabel }) => (
        <SelectItem key={value} value={value}>
          {itemLabel}
        </SelectItem>
      ))}
    </SelectContent>
  </Select>
)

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
  const [write, setWrite] = React.useState(false)
  const [linkWrite, setLinkWrite] = React.useState(false)
  const [pending, setPending] = React.useState(false)
  const searchId = React.useId()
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
  const link = state?.link
  if (!state)
    return (
      <p className="text-sm text-muted-foreground">
        {state === null ? "Sharing unavailable." : "Loading access…"}
      </p>
    )
  return (
    <fieldset disabled={pending} className="grid min-w-0 gap-4">
      <Label htmlFor={searchId}>Share with people</Label>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
        <div className="col-span-2">
          <WorkspaceInviteRecipient
            id={searchId}
            slug={null}
            value={recipient}
            onChange={setRecipient}
            disabled={pending}
          />
        </div>
        <Permission
          label="Person access"
          write={write}
          disabled={pending}
          className="w-full"
          onChange={setWrite}
        />
        <Button
          type="button"
          disabled={!recipient.person}
          onClick={() =>
            recipient.person &&
            void change({
              recipient: recipient.person.id,
              access: write ? "write" : "read",
            })
          }
        >
          Share
        </Button>
      </div>
      {state.people.map((p) => (
        <div key={p.id} className="flex items-center gap-2">
          <div className="min-w-0 flex-1 text-sm">
            <div className="truncate">{p.name}</div>
            <div className="truncate text-xs text-muted-foreground">
              {p.email}
            </div>
          </div>
          <Permission
            label={"Access for " + p.name}
            write={p.write}
            disabled={pending}
            onChange={(w) =>
              void change({ recipient: p.id, access: w ? "write" : "read" })
            }
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => void change({ recipient: p.id, access: "remove" })}
          >
            Remove
          </Button>
        </div>
      ))}
      <section className="grid gap-3 border-t pt-4">
        <h3 className="text-sm font-medium">Anyone with the link</h3>
        <p className="text-xs text-muted-foreground">
          {(link?.write ?? linkWrite)
            ? "Anyone can edit without signing in."
            : "Anyone can read without signing in."}{" "}
          {replaceLegacy
            ? "Creating a link replaces the current custom address."
            : ""}
        </p>
        <div className="flex flex-wrap gap-2">
          <Permission
            label="Link access"
            write={link?.write ?? linkWrite}
            disabled={pending}
            onChange={(w) =>
              link
                ? void change({ recipient: null, access: w ? "write" : "read" })
                : setLinkWrite(w)
            }
          />
          {link ? (
            <Button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(
                    location.origin + link.path,
                  )
                  toast.success("Link copied.")
                } catch {
                  toast.error("Select and copy the link below.")
                }
              }}
            >
              Copy link
            </Button>
          ) : (
            <Button
              type="button"
              onClick={() =>
                void change({
                  recipient: null,
                  access: linkWrite ? "write" : "read",
                })
              }
            >
              {replaceLegacy ? "Replace link" : "Create link"}
            </Button>
          )}
        </div>
        {link && (
          <>
            <Input
              aria-label="Share URL"
              readOnly
              value={location.origin + link.path}
              onFocus={(event) => event.target.select()}
            />
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  void change({
                    recipient: null,
                    access: link.write ? "write" : "read",
                    rotate: true,
                  })
                }
              >
                Rotate link
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  void change({ recipient: null, access: "remove" })
                }
              >
                Disable link
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Rotating or disabling the link disconnects visitors who rely on
              it. Direct shares stay active.
            </p>
          </>
        )}
      </section>
    </fieldset>
  )
}

export const FolderSharing = ({
  folder,
  close,
}: {
  folder: { id: string; name: string } | null
  close: () => void
}) => (
  <Dialog
    open={!!folder}
    onOpenChange={(open) => {
      if (!open) close()
    }}
  >
    <DialogContent className="max-h-[85svh] overflow-y-auto">
      <DialogTitle>Share {folder?.name}</DialogTitle>
      <DialogDescription>
        Access includes all notes and subfolders, including private notes and
        future additions. Editors can also create notes and folders.
      </DialogDescription>
      {folder && <ItemSharing id={folder.id} kind="folder" />}
    </DialogContent>
  </Dialog>
)
