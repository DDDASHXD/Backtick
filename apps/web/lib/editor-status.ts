import { indentUnit } from "@codemirror/language"
import type { EditorState } from "@codemirror/state"

import {
  editorIndentStyles,
  editorTabSizes,
  type EditorPreferences,
} from "@/lib/personal-appearance"

export type EditorIndentStyle = (typeof editorIndentStyles)[number]
export type EditorTabSize = (typeof editorTabSizes)[number]

export type EditorCursorStatus = {
  line: number
  column: number
  lines: number
  length: number
  tabSize: number
  indentStyle: EditorIndentStyle
}

export const editorIndentOptions = [
  { editorIndentStyle: "spaces", editorTabSize: 2 },
  { editorIndentStyle: "spaces", editorTabSize: 4 },
  { editorIndentStyle: "spaces", editorTabSize: 8 },
  { editorIndentStyle: "tabs", editorTabSize: 2 },
  { editorIndentStyle: "tabs", editorTabSize: 4 },
  { editorIndentStyle: "tabs", editorTabSize: 8 },
] as const satisfies ReadonlyArray<
  Pick<EditorPreferences, "editorIndentStyle" | "editorTabSize">
>

const isTabSize = (value: number): value is EditorTabSize =>
  editorTabSizes.some((size) => size === value)

export const indentStyleFromUnit = (unit: string): EditorIndentStyle =>
  unit.includes("\t") ? "tabs" : "spaces"

export const editorCursorStatus = (state: EditorState): EditorCursorStatus => {
  const line = state.doc.lineAt(state.selection.main.head)
  const tabSize = isTabSize(state.tabSize) ? state.tabSize : 4
  return {
    line: line.number,
    column: state.selection.main.head - line.from + 1,
    lines: state.doc.lines,
    length: state.doc.length,
    tabSize,
    indentStyle: indentStyleFromUnit(state.facet(indentUnit)),
  }
}

export const formatEditorCursorLabel = (status: EditorCursorStatus) =>
  `Line ${status.line}, Columns ${status.column} — ${status.lines} Lines`

export const formatEditorSpacesLabel = (status: EditorCursorStatus) =>
  status.indentStyle === "tabs"
    ? `Tabs: ${status.tabSize}`
    : `Spaces: ${status.tabSize}`

export const formatEditorLengthLabel = (status: EditorCursorStatus) =>
  `Length: ${status.length}`

/** Cycle Spaces/Tabs and 2/4/8 like HackMD's status-bar indent control. */
export const nextEditorIndent = (
  style: EditorIndentStyle,
  size: number
): Pick<EditorPreferences, "editorIndentStyle" | "editorTabSize"> => {
  const current = isTabSize(size) ? size : 4
  const index = editorIndentOptions.findIndex(
    (option) =>
      option.editorIndentStyle === style && option.editorTabSize === current
  )
  return editorIndentOptions[(index + 1) % editorIndentOptions.length]!
}
