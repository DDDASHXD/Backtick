import {
  defaultHighlightStyle,
  HighlightStyle,
  syntaxHighlighting,
} from "@codemirror/language"
import { Prec } from "@codemirror/state"
import { oneDarkHighlightStyle, oneDarkTheme } from "@codemirror/theme-one-dark"
import {
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  lineNumbers,
} from "@codemirror/view"
import { tags as tokenTags } from "@lezer/highlight"

import type { EditorPreferences } from "@/lib/personal-appearance"

const ink = "var(--editor-ink, var(--foreground))"
const muted = "var(--editor-muted, var(--muted-foreground))"
const selection =
  "var(--editor-selection, color-mix(in oklch, var(--workspace-accent) 24%, var(--editor-surface)))"

const writingHighlight = (base: HighlightStyle) =>
  syntaxHighlighting(
    HighlightStyle.define(
      base.specs.map((style) =>
        style.tag === tokenTags.heading
          ? {
              tag: tokenTags.heading,
              color: "var(--editor-accent, var(--workspace-accent))",
              fontWeight: "600",
            }
          : style
      )
    )
  )

const lightSyntax = writingHighlight(defaultHighlightStyle)
const darkSyntax = [oneDarkTheme, writingHighlight(oneDarkHighlightStyle)]

export const editorWritingTheme = Prec.high(
  EditorView.theme({
    "&": { height: "100%", color: ink, backgroundColor: "transparent" },
    "&.cm-focused": { outline: "none" },
    ".cm-scroller": {
      fontFamily: "var(--font-mono, ui-monospace), monospace",
      fontSize: "var(--editor-font-size)",
      lineHeight: "1.7",
    },
    ".cm-content": { paddingBlock: "1.5rem 0", caretColor: ink },
    ".cm-line": { paddingInline: 0 },
    ".cm-gutters": {
      backgroundColor: "transparent",
      border: "none",
      color: muted,
    },
    ".cm-lineNumbers .cm-gutterElement": {
      minWidth: "2.25rem",
      paddingInline: "0.75rem 0.25rem",
      fontSize: "0.85em",
      lineHeight: "calc(var(--editor-font-size) * 1.7)",
    },
    ".cm-cursor, .cm-dropCursor": { borderLeftColor: ink },
    ".cm-activeLine, .cm-activeLineGutter": {
      backgroundColor: `color-mix(in oklch, ${ink} 5%, transparent)`,
    },
    ".cm-activeLineGutter": { color: ink },
    ".cm-placeholder": { color: muted },
    "& .cm-selectionBackground, &.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground":
      {
        backgroundColor: selection,
      },
  })
)

export type SourceEditorOptions = Omit<EditorPreferences, "editorFontSize">

export const sourceEditorExtensions = (
  options: SourceEditorOptions,
  appTheme: "light" | "dark"
) => {
  const dark =
    options.editorTheme === "dark" ||
    (options.editorTheme === "app" && appTheme === "dark")
  return [
    options.editorLineNumbers ? lineNumbers() : [],
    options.editorLineWrap ? EditorView.lineWrapping : [],
    options.editorHighlightActiveLine ? highlightActiveLine() : [],
    options.editorLineNumbers && options.editorHighlightActiveLine
      ? highlightActiveLineGutter()
      : [],
    EditorView.contentAttributes.of({
      spellcheck: String(options.editorSpellcheck),
    }),
    dark ? darkSyntax : lightSyntax,
  ]
}

export const richEditorExtensions = (options: SourceEditorOptions) => [
  EditorView.lineWrapping,
  options.editorHighlightActiveLine ? highlightActiveLine() : [],
  EditorView.contentAttributes.of({ spellcheck: String(options.editorSpellcheck) }),
]
