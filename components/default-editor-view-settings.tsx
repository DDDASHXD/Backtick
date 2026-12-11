"use client"

import {
  Edit02Icon,
  Layout2ColumnIcon,
  ViewIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { SettingsGroup } from "@/components/settings-layout"
import { Label } from "@/components/ui/label"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import type { PersonalAppearance } from "@/lib/personal-appearance"
import {
  defaultEditorViewModes,
  editorViewLabels,
  type DefaultEditorView,
} from "@/lib/view-mode"

const viewIcons: Record<DefaultEditorView, typeof Layout2ColumnIcon> = {
  split: Layout2ColumnIcon,
  editor: Edit02Icon,
  preview: ViewIcon,
}

const ViewToggleRow = ({
  title,
  description,
  label,
  value,
  pending,
  onChange,
}: {
  title: string
  description: string
  label: string
  value: DefaultEditorView
  pending: boolean
  onChange: (next: DefaultEditorView) => void
}) => (
  <div className="flex flex-col gap-3 border-t border-border/75 py-3 first:border-t-0 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
    <div className="min-w-0 text-sm">
      <Label className="font-semibold">{title}</Label>
      <p className="mt-1 wrap-anywhere text-muted-foreground">{description}</p>
    </div>
    <ToggleGroup
      value={[value]}
      onValueChange={(next) => {
        const selected = next[0] as DefaultEditorView | undefined
        if (selected) onChange(selected)
      }}
      variant="outline"
      size="sm"
      spacing={0}
      disabled={pending}
      aria-label={label}
      className="shrink-0"
    >
      {defaultEditorViewModes.map((mode) => (
        <ToggleGroupItem
          key={mode}
          value={mode}
          aria-label={editorViewLabels[mode]}
          className="gap-1.5 px-2.5 data-pressed:border-brand-accent data-pressed:bg-accent"
        >
          <HugeiconsIcon icon={viewIcons[mode]} className="size-4" />
          <span>{editorViewLabels[mode]}</span>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  </div>
)

export const DefaultEditorViewSettings = ({
  value,
  pending,
  change,
}: {
  value: Pick<
    PersonalAppearance,
    "defaultDesktopEditorView" | "defaultMobileEditorView"
  >
  pending: boolean
  change: <K extends "defaultDesktopEditorView" | "defaultMobileEditorView">(
    key: K,
    next: PersonalAppearance[K]
  ) => void
}) => (
  <SettingsGroup
    title="Default editor view"
    description="Choose how editable notes open on each kind of device. Switching views in a note won’t change these settings. Book and Slides stay available from the note menu."
  >
    <ViewToggleRow
      title="Desktop"
      description="Used on wider screens when you open an editable note."
      label="Desktop default editor view"
      value={value.defaultDesktopEditorView}
      pending={pending}
      onChange={(next) => change("defaultDesktopEditorView", next)}
    />
    <ViewToggleRow
      title="Mobile"
      description="Used on phones and narrow windows when you open an editable note."
      label="Mobile default editor view"
      value={value.defaultMobileEditorView}
      pending={pending}
      onChange={(next) => change("defaultMobileEditorView", next)}
    />
  </SettingsGroup>
)
