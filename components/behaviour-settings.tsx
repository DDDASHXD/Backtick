"use client"

import {
  BookOpen01Icon,
  Edit02Icon,
  Layout2ColumnIcon,
  Presentation01Icon,
  ViewIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import {
  AccountPreferenceForm,
  PreferenceOptions,
} from "@/components/preference-controls"
import { SettingsGroup, SettingsPage } from "@/components/settings-layout"
import { behaviourDefaults } from "@/lib/personal-appearance"
import { editorViewLabels, editorViewModes } from "@/lib/view-mode"

const viewIcons = {
  split: Layout2ColumnIcon,
  editor: Edit02Icon,
  preview: ViewIcon,
  book: BookOpen01Icon,
  slide: Presentation01Icon,
}

export const BehaviourSettings = () => (
  <SettingsPage
    title="Behaviour"
    description="Choose how WhackMD opens your notes. These settings follow your account."
  >
    <AccountPreferenceForm defaults={behaviourDefaults}>
      {({ value, pending, change }) => (
        <SettingsGroup
          title="Default editor view"
          description="Use this view whenever you open an editable note. Switching views in a note won’t change this setting."
        >
          <PreferenceOptions
            label="Default editor view"
            options={editorViewModes}
            value={value.defaultEditorView}
            disabled={pending}
            onChange={(next) => change("defaultEditorView", next)}
            renderPreview={(mode) => ({
              label: editorViewLabels[mode],
              preview: (
                <HugeiconsIcon icon={viewIcons[mode]} className="size-5" />
              ),
            })}
          />
        </SettingsGroup>
      )}
    </AccountPreferenceForm>
  </SettingsPage>
)
