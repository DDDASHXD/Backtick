"use client"

import * as React from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { createSharedItem } from "@/lib/server/sharing"

export const AccessCheck = ({
  context,
  id,
  kind,
  write,
}: {
  context: string
  id: string
  kind: string
  write: boolean
}) => {
  React.useEffect(() => {
    let active = true
    const check = async () => {
      try {
        const response = await fetch(
          "/api/shared-access?kind=" + kind + "&id=" + id,
          { headers: { "x-backtick-share": context }, cache: "no-store" },
        )
        if (response.ok && (await response.json()).write !== write && active)
          location.reload()
      } catch {
        /* Retry on the next interval. */
      }
    }
    const timer = setInterval(check, 5000)
    window.addEventListener("pageshow", check)
    return () => {
      active = false
      clearInterval(timer)
      window.removeEventListener("pageshow", check)
    }
  }, [context, id, kind, write])
  return null
}

export const SharedCreate = ({
  context,
  id,
}: {
  context: string
  id: string
}) => {
  const [kind, setKind] = React.useState<"folder" | "note" | null>(null)
  const [pending, setPending] = React.useState(false)
  return (
    <div className="flex gap-2">
      <Button variant="outline" onClick={() => setKind("folder")}>
        New folder
      </Button>
      <Button onClick={() => setKind("note")}>New note</Button>
      <Dialog
        open={!!kind}
        onOpenChange={(open) => {
          if (!open) setKind(null)
        }}
      >
        <DialogContent>
          <DialogTitle>New {kind}</DialogTitle>
          <form
            className="grid gap-4"
            onSubmit={async (e) => {
              e.preventDefault()
              if (!kind) return
              const name = String(new FormData(e.currentTarget).get("name"))
              setPending(true)
              try {
                const href = await createSharedItem(id, context, kind, name)
                if (href) {
                  location.assign(href)
                  return
                }
              } catch {}
              toast.error(
                "Could not create " +
                  kind +
                  ". Check your access and try again.",
              )
              setPending(false)
            }}
          >
            <Input
              required
              name="name"
              aria-label="Name"
              placeholder="Name"
              maxLength={kind === "folder" ? 120 : 200}
            />
            <Button type="submit" disabled={pending}>
              Create
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
