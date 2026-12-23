"use client"

import { Copy01Icon, Tick02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import * as React from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { copyText } from "@/lib/clipboard"

export const CopyInviteButton = ({ link }: { link: string }) => {
  const [copied, setCopied] = React.useState(false)
  const timer = React.useRef<number | undefined>(undefined)
  React.useEffect(() => () => window.clearTimeout(timer.current), [])

  const label = copied ? "Invite link copied" : "Copy invite link"
  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="icon-sm"
        title={label}
        aria-label={label}
        onClick={async () => {
          try {
            if (await copyText(link)) {
              window.clearTimeout(timer.current)
              setCopied(true)
              timer.current = window.setTimeout(() => setCopied(false), 1800)
              return
            }
          } catch {
            // A denied clipboard must not display the success state.
          }
          toast.error("Could not copy the invite link.")
        }}
      >
        <HugeiconsIcon
          icon={copied ? Tick02Icon : Copy01Icon}
          aria-hidden="true"
        />
      </Button>
      <span role="status" className="sr-only">
        {copied ? "Invite link copied." : ""}
      </span>
    </>
  )
}
