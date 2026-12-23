"use client"
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react"
import {
  Add01Icon,
  ArrowDown01Icon,
  ArrowLeft01Icon,
  Bookmark01Icon,
  Cancel01Icon,
  CheckListIcon,
  Clock01Icon,
  Comment01Icon,
  Copy01Icon,
  Delete02Icon,
  File01Icon,
  Folder01Icon,
  Globe02Icon,
  GridViewIcon,
  Home01Icon,
  Link01Icon,
  ListViewIcon,
  MoreHorizontalIcon,
  Notification01Icon,
  PaintBoardIcon,
  PinIcon,
  PuzzleIcon,
  Search01Icon,
  Setting07Icon,
  Share01Icon,
  SourceCodeIcon,
  Tag01Icon,
  TextBoldIcon,
  TextItalicIcon,
  Tick02Icon,
  UserGroupIcon,
} from "@hugeicons/core-free-icons"

export const icons = {
  add: Add01Icon,
  down: ArrowDown01Icon,
  back: ArrowLeft01Icon,
  bookmark: Bookmark01Icon,
  close: Cancel01Icon,
  checklist: CheckListIcon,
  recent: Clock01Icon,
  comment: Comment01Icon,
  copy: Copy01Icon,
  trash: Delete02Icon,
  file: File01Icon,
  folder: Folder01Icon,
  globe: Globe02Icon,
  grid: GridViewIcon,
  home: Home01Icon,
  link: Link01Icon,
  list: ListViewIcon,
  more: MoreHorizontalIcon,
  notifications: Notification01Icon,
  appearance: PaintBoardIcon,
  pin: PinIcon,
  plugin: PuzzleIcon,
  search: Search01Icon,
  settings: Setting07Icon,
  share: Share01Icon,
  code: SourceCodeIcon,
  tag: Tag01Icon,
  bold: TextBoldIcon,
  italic: TextItalicIcon,
  check: Tick02Icon,
  people: UserGroupIcon,
} satisfies Record<string, IconSvgElement>

export function Icon({
  name,
  size = 16,
}: {
  name: keyof typeof icons
  size?: number
}) {
  return <HugeiconsIcon icon={icons[name]} size={size} aria-hidden="true" />
}
