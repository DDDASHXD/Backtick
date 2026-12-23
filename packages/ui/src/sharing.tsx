"use client"
import * as React from "react"
import { toast } from "sonner"
import { Button } from "./button"
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "./dialog"
import { Input } from "./input"
import { Label } from "./label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./select"

type PermissionValue = "read" | "write"

const permissionItems: { value: PermissionValue; label: string }[] = [
  { value: "read", label: "Can read" },
  { value: "write", label: "Can edit" },
]

export const AccessSelect = ({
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

export type ShareChange = {
  recipient: string | null
  access: "read" | "write" | "remove"
  rotate?: boolean
}
export type ShareState = {
  people: { id: string; name: string; email: string; write: boolean }[]
  link: { path: string; write: boolean } | null
}

export function SharePanel({
  state,
  change,
  recipientId,
  renderRecipient,
  pending = false,
  replaceLegacy = false,
}: {
  state: ShareState
  change: (input: ShareChange) => void
  recipientId?: string
  renderRecipient: (id: string) => React.ReactNode
  pending?: boolean
  replaceLegacy?: boolean
}) {
  const searchId = React.useId()
  const [write, setWrite] = React.useState(false)
  const [linkWrite, setLinkWrite] = React.useState(false)
  const link = state.link
  const linkUrl = link
    ? (typeof window === "undefined" ? "" : window.location.origin) + link.path
    : ""
  return (
    <fieldset disabled={pending} className="grid min-w-0 gap-4">
      <Label htmlFor={searchId}>Share with people</Label>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
        <div className="col-span-2">{renderRecipient(searchId)}</div>
        <AccessSelect
          label="Person access"
          write={write}
          disabled={pending}
          className="w-full"
          onChange={setWrite}
        />
        <Button
          type="button"
          disabled={!recipientId}
          onClick={() =>
            recipientId &&
            void change({
              recipient: recipientId,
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
          <AccessSelect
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
          <AccessSelect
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
                  await navigator.clipboard.writeText(linkUrl)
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
              value={linkUrl}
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

export function Modal({
  open,
  onOpenChange,
  title,
  description,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: React.ReactNode
  description?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85svh] overflow-y-auto">
        <DialogTitle>{title}</DialogTitle>
        {description && <DialogDescription>{description}</DialogDescription>}
        {children}
      </DialogContent>
    </Dialog>
  )
}
export function ShareDialog({
  kind,
  title,
  description,
  ...props
}: React.ComponentProps<typeof Modal> & { kind?: "folder" | "note" }) {
  return (
    <Modal
      {...props}
      title={<>Share {title}</>}
      description={
        description ??
        (kind === "folder"
          ? "Access includes all notes and subfolders, including private notes and future additions. Editors can also create notes and folders."
          : undefined)
      }
    />
  )
}
