import { emacs } from "@replit/codemirror-emacs"
import { vim } from "@replit/codemirror-vim"
import type { Extension } from "@codemirror/state"
import { Prec } from "@codemirror/state"
import { kakoune } from "codemirror-kakoune"

import {
  editorKeymaps,
  type EditorPreferences,
} from "@/lib/personal-appearance"

export const editorKeymapLabels = {
  sublime: "Sublime",
  emacs: "Emacs",
  vim: "Vim",
  kakoune: "Kakoune",
} as const satisfies Record<(typeof editorKeymaps)[number], string>

export const editorKeymapOptions = editorKeymaps.map((value) => ({
  value,
  label: editorKeymapLabels[value],
}))

/**
 * Modal/editor keymaps for the Markdown source pane only.
 * Sublime uses CodeMirror's default keymap (already installed separately).
 */
export const sourceEditorKeymap = (
  keymap: EditorPreferences["editorKeymap"]
): Extension => {
  switch (keymap) {
    case "emacs":
      return Prec.high(emacs())
    case "vim":
      return Prec.high(vim())
    case "kakoune":
      return Prec.high(kakoune())
    case "sublime":
    default:
      return []
  }
}
