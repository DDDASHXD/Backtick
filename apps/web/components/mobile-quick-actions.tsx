"use client"

import {
  Bookmark01Icon,
  Clock01Icon,
  Delete02Icon,
  File01Icon,
  Home01Icon,
  Notification01Icon,
  Setting07Icon,
  Tag01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import Link from "next/link"

import { usePersonalAppearance } from "@/components/app-appearance"
import { CommandPaletteButton } from "@/components/command-palette"
import { QuickNoteButton } from "@/components/quick-note-button"
import { buttonVariants } from "@/components/ui/button"
import { mobileActionLabels, orderedMobileActions } from "@/lib/mobile-actions"
import { quickNotesPath } from "@/lib/paths"

const size = "size-11 min-h-[44px] min-w-[44px] rounded-full"

export function MobileQuickActions({
  workspaceSlug,
  onNavigate,
}: {
  workspaceSlug: string
  onNavigate: () => void
}) {
  const { preferences } = usePersonalAppearance()
  const root = `/w/${workspaceSlug}`
  const links = {
    home: { href: root, icon: Home01Icon },
    quickNotes: { href: quickNotesPath(workspaceSlug), icon: File01Icon },
    bookmarks: { href: `${root}?view=bookmarks`, icon: Bookmark01Icon },
    activity: { href: `${root}?view=activity`, icon: Clock01Icon },
    untagged: { href: `${root}?view=untagged`, icon: Tag01Icon },
    trash: { href: `${root}?view=trash`, icon: Delete02Icon },
    notifications: { href: "/notifications", icon: Notification01Icon },
    settings: { href: "/settings", icon: Setting07Icon },
  }

  return orderedMobileActions(preferences).map((action) => {
    if (action === "newQuickNote")
      return <QuickNoteButton key={action} compact className={size} />
    if (action === "search")
      return <CommandPaletteButton key={action} compact className={size} />
    const { href, icon } = links[action]
    return (
      <Link
        key={action}
        href={href}
        onClick={onNavigate}
        aria-label={mobileActionLabels[action]}
        className={buttonVariants({
          variant: "ghost",
          size: "icon",
          className: size,
        })}
      >
        <HugeiconsIcon icon={icon} aria-hidden="true" />
      </Link>
    )
  })
}
