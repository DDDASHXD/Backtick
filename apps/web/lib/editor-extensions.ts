import {
  defaultHighlightStyle,
  HighlightStyle,
  indentUnit,
  syntaxHighlighting,
} from "@codemirror/language"
import { EditorSelection, EditorState, Prec } from "@codemirror/state"
import { oneDarkHighlightStyle, oneDarkTheme } from "@codemirror/theme-one-dark"
import {
  EditorView,
  GutterMarker,
  gutter,
  gutters,
  highlightActiveLine,
  highlightActiveLineGutter,
  lineNumbers,
} from "@codemirror/view"
import { tags as tokenTags } from "@lezer/highlight"

import type { EditorPreferences } from "@/lib/personal-appearance"
import { tableMarkdownFromClipboard } from "@/lib/smart-paste"

class RelativeLineMarker extends GutterMarker {
  constructor(readonly text: string) {
    super()
  }

  eq(other: RelativeLineMarker) {
    return this.text === other.text
  }

  toDOM() {
    return document.createTextNode(this.text)
  }
}

const ink = "var(--editor-ink, var(--foreground))"
const muted = "var(--editor-muted, var(--muted-foreground))"
const accent = "var(--editor-accent, var(--workspace-accent))"
const selection =
  "var(--editor-selection, color-mix(in oklch, var(--workspace-accent) 24%, var(--editor-surface)))"

const writingHighlight = (base: HighlightStyle) =>
  syntaxHighlighting(
    HighlightStyle.define(
      base.specs.map((style) =>
        style.tag === tokenTags.heading
          ? {
              tag: tokenTags.heading,
              color: accent,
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
    ".cm-line": { paddingInline: "0.5rem 0" },
    ".cm-gutters": {
      backgroundColor: "transparent",
      border: "none",
      borderInlineEnd: `1px solid color-mix(in oklch, ${ink} 14%, transparent)`,
      color: muted,
    },
    ".cm-lineNumbers": { cursor: "pointer" },
    ".cm-lineNumbers .cm-gutterElement": {
      minWidth: "2.5rem",
      paddingInline: "0.75rem 0.65rem",
      fontSize: "0.85em",
      lineHeight: "calc(var(--editor-font-size) * 1.7)",
      borderRadius: "0.35rem",
    },
    ".cm-lineNumbers .cm-gutterElement:hover, .cm-lineNumbers .cm-gutterElement[data-line-menu]": {
      backgroundColor: `color-mix(in oklch, ${accent} 22%, transparent)`,
      color: ink,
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

export type SourceEditorOptions = Omit<
  EditorPreferences,
  "editorFontSize" | "editorKeymap" | "editorShowToolbar" | "editorSmartTables"
>

export type LineNumberClick = {
  line: number
  text: string
  anchor: HTMLElement
}

const smartPasteHandler = (enabled: boolean) =>
  enabled
    ? EditorView.domEventHandlers({
        paste(event, view) {
          const clipboard = event.clipboardData
          if (!clipboard) return false
          const table = tableMarkdownFromClipboard({
            text: clipboard.getData("text/plain"),
            html: clipboard.getData("text/html"),
          })
          if (!table) return false
          event.preventDefault()
          const { from, to } = view.state.selection.main
          const insert =
            (from > 0 && view.state.doc.sliceString(from - 1, from) !== "\n"
              ? "\n"
              : "") +
            table +
            "\n"
          view.dispatch({
            changes: { from, to, insert },
            selection: { anchor: from + insert.length },
            userEvent: "input.paste",
          })
          return true
        },
      })
    : []

const lineNumberClickHandlers = (
  lineNumberMenu?: { onClick: (click: LineNumberClick) => void }
) => ({
  mousedown(view: EditorView, block: { from: number }, event: Event) {
    if (!(event instanceof MouseEvent) || event.button !== 0) return false
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey)
      return false
    const target = event.target
    if (!(target instanceof HTMLElement)) return false
    const anchor = target.closest(".cm-gutterElement")
    if (!(anchor instanceof HTMLElement)) return false
    const line = view.state.doc.lineAt(block.from)
    event.preventDefault()
    view.dispatch({
      selection: EditorSelection.range(line.from, line.to),
      userEvent: "select.lineNumber",
    })
    lineNumberMenu?.onClick({
      line: line.number,
      text: line.text,
      anchor,
    })
    return true
  },
})

const lineNumberGutter = (
  options: SourceEditorOptions,
  lineNumberMenu?: { onClick: (click: LineNumberClick) => void }
) => {
  const showNumbers =
    options.editorLineNumbers || options.editorRelativeLineNumbers
  if (!showNumbers) return []
  const handlers = lineNumberClickHandlers(lineNumberMenu)
  if (!options.editorRelativeLineNumbers) {
    return lineNumbers({ domEventHandlers: handlers })
  }
  return [
    gutters(),
    gutter({
      class: "cm-lineNumbers",
      renderEmptyElements: false,
      lineMarker(view, line) {
        const number = view.state.doc.lineAt(line.from).number
        const current = view.state.doc.lineAt(view.state.selection.main.head).number
        return new RelativeLineMarker(
          number === current ? String(number) : String(Math.abs(number - current))
        )
      },
      lineMarkerChange: (update) => update.selectionSet || update.docChanged,
      initialSpacer: () => new RelativeLineMarker("9"),
      updateSpacer(spacer, update) {
        const width = String(update.state.doc.lines).length
        const next = "9".repeat(Math.max(1, width))
        return spacer instanceof RelativeLineMarker && spacer.text === next
          ? spacer
          : new RelativeLineMarker(next)
      },
      domEventHandlers: handlers,
    }),
  ]
}

export const editorIndentExtensions = (
  options: Pick<SourceEditorOptions, "editorIndentStyle" | "editorTabSize">
) => [
  EditorState.tabSize.of(options.editorTabSize),
  indentUnit.of(
    options.editorIndentStyle === "tabs"
      ? "\t"
      : " ".repeat(options.editorTabSize)
  ),
]

export const sourceEditorExtensions = (
  options: SourceEditorOptions,
  appTheme: "light" | "dark",
  lineNumberMenu?: { onClick: (click: LineNumberClick) => void }
) => {
  const dark =
    options.editorTheme === "dark" ||
    (options.editorTheme === "app" && appTheme === "dark")
  const showNumbers =
    options.editorLineNumbers || options.editorRelativeLineNumbers
  return [
    editorIndentExtensions(options),
    lineNumberGutter(options, lineNumberMenu),
    options.editorLineWrap ? EditorView.lineWrapping : [],
    options.editorHighlightActiveLine ? highlightActiveLine() : [],
    showNumbers && options.editorHighlightActiveLine
      ? highlightActiveLineGutter()
      : [],
    EditorView.contentAttributes.of({
      spellcheck: String(options.editorSpellcheck),
    }),
    smartPasteHandler(options.editorSmartPaste),
    dark ? darkSyntax : lightSyntax,
  ]
}

export const richEditorExtensions = (options: SourceEditorOptions) => [
  editorIndentExtensions(options),
  EditorView.lineWrapping,
  options.editorHighlightActiveLine ? highlightActiveLine() : [],
  EditorView.contentAttributes.of({ spellcheck: String(options.editorSpellcheck) }),
  smartPasteHandler(options.editorSmartPaste),
]
