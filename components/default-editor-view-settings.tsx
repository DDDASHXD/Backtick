"use client"

import {
  Edit02Icon,
  Layout2ColumnIcon,
  ViewIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { PreferenceOptions } from "@/components/preference-controls"
import { SettingsGroup, SettingsRow } from "@/components/settings-layout"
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
    <SettingsRow
      title="Desktop"
      description="Used on wider screens when you open an editable note."
    >
      <PreferenceOptions
        label="Desktop default editor view"
        options={defaultEditorViewModes}
        value={value.defaultDesktopEditorView}
        disabled={pending}
        onChange={(next) => change("defaultDesktopEditorView", next)}
        renderPreview={(mode) => ({
          label: editorViewLabels[mode],
          preview: (
            <HugeiconsIcon icon={viewIcons[mode]} className="size-5" />
          ),
        })}
      />
    </SettingsRow>
    <SettingsRow
      title="Mobile"
      description="Used on phones and narrow windows when you open an editable note."
    >
      <PreferenceOptions
        label="Mobile default editor view"
        options={defaultEditorViewModes}
        value={value.defaultMobileEditorView}
        disabled={pending}
        onChange={(next) => change("defaultMobileEditorView", next)}
        renderPreview={(mode) => ({
          label: editorViewLabels[mode],
          preview: (
            <HugeiconsIcon icon={viewIcons[mode]} className="size-5" />
          ),
        })}
      />
    </SettingsRow>
  </SettingsGroup>
)
