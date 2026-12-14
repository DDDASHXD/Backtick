"use client"

import { Robot01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import * as React from "react"

import { IdentityAvatar } from "@/components/identity-avatar"
import type { CollabPeer } from "@/lib/collab/provider"
import { cn } from "@/lib/utils"

export const CollabPresence = ({
  local,
  peers,
  className,
}: {
  local: CollabPeer | null
  peers: CollabPeer[]
  className?: string
}) => {
  if (!local && peers.length === 0) return null
  const shown = [
    ...(local ? [local] : []),
    ...peers.filter((peer) => peer.id === "mcp"),
    ...peers.filter((peer) => peer.id !== "mcp"),
  ].slice(0, 6)
  const extra = Math.max(0, (local ? 1 : 0) + peers.length - shown.length)

  return (
    <div
      className={cn("flex items-center", className)}
      aria-label="Collaborators"
      title={shown.map((peer) => peer.name).join(", ")}
    >
      {shown.map((peer, index) => (
        <span
          key={`${peer.id}:${index}`}
          className="relative inline-flex shrink-0 rounded-full p-px"
          style={{
            marginInlineStart: index ? -6 : 0,
            backgroundColor: peer.color,
            zIndex: shown.length - index,
          }}
          title={peer.name}
        >
          <span className="rounded-full bg-background p-0.5">
            {peer.id === "mcp" ? (
              <span className="flex size-6 items-center justify-center rounded-full bg-violet-600 text-white" role="img" aria-label={peer.name}>
                <HugeiconsIcon icon={Robot01Icon} size={16} aria-hidden="true" />
              </span>
            ) : (
              <IdentityAvatar
                name={peer.name}
                kind="account"
                imageUrl={peer.avatarUrl}
                className="size-6"
              />
            )}
          </span>
        </span>
      ))}
      {extra > 0 ? (
        <span className="ms-1.5 text-xs text-muted-foreground">+{extra}</span>
      ) : null}
    </div>
  )
}
