"use client"

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { cn } from "@/lib/utils"

export const IdentityAvatar = ({
  name,
  kind,
  className,
}: {
  name: string
  kind: "workspace" | "account"
  className?: string
}) => {
  const preset = kind === "workspace" ? "glass" : "thumbs"
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => Array.from(part)[0] ?? "")
    .join("")
    .toUpperCase()
  return (
    <Avatar
      aria-hidden="true"
      className={cn(
        "overflow-hidden",
        kind === "workspace" &&
          "rounded-lg after:rounded-[inherit] *:data-[slot^=avatar-]:rounded-none",
        className
      )}
    >
      <AvatarImage
        key={name}
        src={`https://api.dicebear.com/11.x/${preset}/svg?${new URLSearchParams({ seed: name })}`}
        alt=""
        referrerPolicy="no-referrer"
      />
      <AvatarFallback className="text-[0.65rem] font-semibold">
        {initials || "?"}
      </AvatarFallback>
    </Avatar>
  )
}
