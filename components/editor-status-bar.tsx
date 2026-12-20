"use client"

import { Wrench01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import Link from "next/link"
import * as React from "react"

import { Button, buttonVariants } from "@/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import {
  editorKeymapLabels,
  editorKeymapOptions,
} from "@/lib/editor-keymaps"
import {
  formatEditorCursorLabel,
  formatEditorLengthLabel,
  formatEditorSpacesLabel,
  nextEditorIndent,
  type EditorCursorStatus,
} from "@/lib/editor-status"
import {
  editorKeymaps,
  type EditorPreferences,
} from "@/lib/personal-appearance"
import { cn } from "@/lib/utils"

const statusToggles = [
  {
    key: "editorLineWrap",
    title: "Enable word wrap",
  },
  {
    key: "editorShowToolbar",
    title: "Show editor toolbar",
  },
  {
    key: "editorSmartTables",
    title: "Smart table editor",
    description: "Edit cells and calculate formulas in the visual editor.",
  },
  {
    key: "editorSmartPaste",
    title: "Enable smart paste",
    description: "Automatically converts pasted HTML or rich text into Markdown",
  },
  {
    key: "editorRelativeLineNumbers",
    title: "Enable relative line number",
    description:
      "Shows line numbers relative to the cursor, useful for Vim-style navigation",
  },
] as const satisfies ReadonlyArray<{
  key: keyof EditorPreferences
  title: string
  description?: string
}>

const Divider = () => (
  <span aria-hidden="true" className="h-3 w-px shrink-0 bg-white/20" />
)

export const EditorStatusBar = ({
  status,
  preferences,
  canPersist,
  onChange,
  className,
}: {
  status: EditorCursorStatus
  preferences: Pick<
    EditorPreferences,
    | "editorLineWrap"
    | "editorShowToolbar"
    | "editorSmartPaste"
    | "editorSmartTables"
    | "editorRelativeLineNumbers"
    | "editorKeymap"
  >
  canPersist: boolean
  onChange: (patch: Partial<EditorPreferences>) => void
  className?: string
}) => {
  const [open, setOpen] = React.useState(false)
  const keymapItems = React.useMemo(
    () =>
      editorKeymapOptions.map(({ value, label }) => ({
        value,
        label,
      })),
    []
  )

  return (
    <div
      data-slot="editor-status-chrome"
      className={cn(
        "editor-status-chrome absolute inset-x-0 bottom-0 z-20 flex justify-end",
        className
      )}
    >
      <div
        data-slot="editor-status-bar"
        className="editor-status-bar pointer-events-auto max-w-full text-[11px] leading-none text-white/70"
        role="status"
        aria-label="Editor status"
      >
        <div className="flex max-w-full items-center gap-2 overflow-x-auto px-3 pt-1.5 pb-[calc(var(--editor-status-ledge)+0.35rem)]">
        <span className="whitespace-nowrap tabular-nums">
          {formatEditorCursorLabel(status)}
        </span>
        <Divider />
        <button
          type="button"
          className="whitespace-nowrap rounded-sm px-1 py-0.5 tabular-nums hover:bg-white/10 hover:text-white"
          aria-label={`Indent with ${status.indentStyle}, size ${status.tabSize}. Click to change.`}
          title="Click to cycle Spaces/Tabs indent size"
          onClick={() => onChange(nextEditorIndent(status.indentStyle, status.tabSize))}
        >
          {formatEditorSpacesLabel(status)}
        </button>
        <Divider />
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="size-6 rounded-sm text-white/70 hover:bg-white/10 hover:text-white"
              />
            }
            aria-label="Editor settings"
            title="Editor settings"
          >
            <HugeiconsIcon icon={Wrench01Icon} className="size-3.5" strokeWidth={1.75} />
          </PopoverTrigger>
          <PopoverContent
            align="end"
            side="top"
            sideOffset={8}
            className="max-h-[min(85dvh,var(--available-height))] w-80 max-w-[95vw] gap-0 overflow-y-auto border-border/70 bg-[#2e2e32] p-0 text-white ring-white/10"
          >
            <PopoverHeader className="border-b border-white/10 px-3 py-2.5">
              <PopoverTitle className="text-sm text-white">Settings</PopoverTitle>
            </PopoverHeader>
            <div className="grid gap-3 p-3">
              <div className="grid gap-1.5 rounded-lg border border-white/10 bg-black/20 p-2.5">
                <label
                  htmlFor="editor-status-keymap"
                  className="text-xs font-medium text-white/70"
                >
                  Keymap
                </label>
                <Select<string>
                  items={keymapItems}
                  value={preferences.editorKeymap}
                  onValueChange={(value) => {
                    if (
                      value === null ||
                      !editorKeymaps.includes(
                        value as (typeof editorKeymaps)[number]
                      )
                    ) {
                      return
                    }
                    onChange({
                      editorKeymap: value as EditorPreferences["editorKeymap"],
                    })
                  }}
                >
                  <SelectTrigger
                    id="editor-status-keymap"
                    className="h-8 w-full min-w-0 border-white/15 bg-[#3a3a3e] text-white hover:bg-[#45454a] dark:bg-[#3a3a3e]"
                  >
                    <SelectValue>
                      {editorKeymapLabels[preferences.editorKeymap]}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent
                    alignItemWithTrigger={false}
                    className="dark border-white/15 bg-[#2e2e32] text-white"
                  >
                    {editorKeymapOptions.map(({ value, label }) => (
                      <SelectItem
                        key={value}
                        value={value}
                        className="focus:bg-white/10 data-highlighted:bg-white/10"
                      >
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-0">
                {statusToggles.map((item) => {
                  const id = `editor-status-${item.key}`
                  const descriptionId = `${id}-description`
                  const checked = Boolean(preferences[item.key])
                  return (
                    <label
                      key={item.key}
                      htmlFor={id}
                      className="flex cursor-pointer items-start justify-between gap-3 rounded-md px-2.5 py-2.5 hover:bg-white/5"
                    >
                      <span className="grid min-w-0 gap-0.5">
                        <span className="text-sm text-white">{item.title}</span>
                        {"description" in item && item.description ? (
                          <span
                            id={descriptionId}
                            className="text-xs leading-snug text-white/55"
                          >
                            {item.description}
                          </span>
                        ) : null}
                      </span>
                      <Switch
                        id={id}
                        size="sm"
                        checked={checked}
                        aria-describedby={
                          "description" in item && item.description
                            ? descriptionId
                            : undefined
                        }
                        onCheckedChange={(next) =>
                          onChange({
                            [item.key]: next,
                          } as Partial<EditorPreferences>)
                        }
                        className="mt-0.5 data-checked:bg-violet-500"
                      />
                    </label>
                  )
                })}
              </div>
            </div>
            {canPersist ? (
              <div className="border-t border-white/10 p-2">
                <Link
                  href="/settings/editor"
                  className={cn(
                    buttonVariants({ variant: "ghost", size: "sm" }),
                    "w-full justify-center text-white/80 hover:bg-white/10 hover:text-white"
                  )}
                  onClick={() => setOpen(false)}
                >
                  More settings
                </Link>
              </div>
            ) : null}
          </PopoverContent>
        </Popover>
        <Divider />
        <span className="whitespace-nowrap tabular-nums">
          {formatEditorLengthLabel(status)}
        </span>
        </div>
      </div>
    </div>
  )
}
