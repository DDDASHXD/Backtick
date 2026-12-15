"use client"

import {
  CheckListIcon,
  CodeIcon,
  Comment01Icon,
  HeadingIcon,
  Image01Icon,
  LeftToRightListBulletIcon,
  LeftToRightListNumberIcon,
  Link01Icon,
  MinusSignIcon,
  MoreHorizontalIcon,
  Redo02Icon,
  SourceCodeIcon,
  TableIcon,
  TextBoldIcon,
  TextItalicIcon,
  TextStrikethroughIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import * as React from "react"

import { useCommands } from "./plugin-host"
import { actions } from "@/lib/actions"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"

const primaryTools = [
  [
    { action: actions.edit.undo, icon: Redo02Icon, flip: true },
    { action: actions.edit.redo, icon: Redo02Icon },
  ],
  [
    { action: actions.edit.heading, icon: HeadingIcon },
    { action: actions.edit.bold, icon: TextBoldIcon },
    { action: actions.edit.italic, icon: TextItalicIcon },
    { action: actions.edit.bulletList, icon: LeftToRightListBulletIcon },
    { action: actions.edit.link, icon: Link01Icon },
  ],
] as const

const moreTools = [
  { action: actions.edit.strike, icon: TextStrikethroughIcon },
  { action: actions.edit.code, icon: CodeIcon },
  { action: actions.edit.codeBlock, icon: SourceCodeIcon },
  { action: actions.edit.orderedList, icon: LeftToRightListNumberIcon },
  { action: actions.edit.taskList, icon: CheckListIcon },
  { action: actions.edit.image, icon: Image01Icon },
  { action: actions.edit.table, icon: TableIcon },
  { action: actions.edit.separator, icon: MinusSignIcon },
  { action: actions.edit.comment, icon: Comment01Icon },
]

export const NoteFormatToolbar = ({
  className,
  restoreFocus,
}: {
  className?: string
  restoreFocus?: () => HTMLElement | true | null | undefined
}) => {
  const commands = useCommands()
  const formattingApplied = React.useRef(false)

  return (
    <div
      role="group"
      aria-label="Markdown formatting"
      className={cn(
        "flex shrink-0 flex-wrap items-center gap-1.5 px-3 pb-2 @md:px-6 @md:pb-3",
        className
      )}
    >
      {primaryTools.map((group) => (
        <div
          key={group[0].action.id}
          className="flex items-center rounded-full bg-workspace-tile p-0.5"
        >
          {group.map((tool) => (
            <Button
              key={tool.action.id}
              variant="ghost"
              size="icon-sm"
              className="rounded-full text-muted-foreground"
              aria-label={tool.action.name}
              title={tool.action.name}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => void tool.action()}
            >
              <HugeiconsIcon
                icon={tool.icon}
                className={"flip" in tool ? "-scale-x-100" : undefined}
              />
            </Button>
          ))}
        </div>
      ))}
      <DropdownMenu
        onOpenChange={(open) => {
          if (open) formattingApplied.current = false
        }}
      >
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="sm"
              className="rounded-full bg-workspace-tile px-2.5 text-muted-foreground"
            />
          }
          aria-label="More formatting"
          title="More formatting"
        >
          <HugeiconsIcon icon={MoreHorizontalIcon} />
          <span className="text-xs">More</span>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          className="w-52"
          finalFocus={() =>
            formattingApplied.current ? restoreFocus?.() ?? true : true
          }
        >
          {commands.map((c, i) => <DropdownMenuItem key={i} onClick={() => { formattingApplied.current = true; void c.run() }}>{c.name}</DropdownMenuItem>)}
          {moreTools.map(({ action, icon }) => (
            <DropdownMenuItem
              key={action.id}
              onClick={() => {
                formattingApplied.current = action !== actions.edit.image
                void action()
              }}
            >
              <HugeiconsIcon icon={icon} />
              {action.name}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
