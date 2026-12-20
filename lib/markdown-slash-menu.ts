import {
  type Completion,
  type CompletionContext,
  type CompletionResult,
  pickedCompletion,
  snippet,
} from "@codemirror/autocomplete"
import { syntaxTree } from "@codemirror/language"
import { Facet, EditorState } from "@codemirror/state"
import {
  Decoration,
  EditorView,
  ViewPlugin,
  WidgetType,
  type DecorationSet,
  type ViewUpdate,
} from "@codemirror/view"

import { todoPrefix } from "./todos"
import { editingTimeMarkdown } from "@/lib/markdown-time"

/** Opens the note image dialog from `/image` when provided on the editor. */
export const slashMenuOpenImage = Facet.define<
  (view: EditorView) => void,
  ((view: EditorView) => void) | undefined
>({
  combine: (handlers) => handlers[0],
})

export const slashMenuPickDocument = Facet.define<(view:EditorView)=>void,((view:EditorView)=>void)|undefined>({combine:handlers=>handlers[0]})

export const slashCommandPlaceholderText = 'type "/" to see commands'

class SlashCommandPlaceholder extends WidgetType {
  toDOM() {
    const wrap = document.createElement("span")
    wrap.className = "cm-placeholder cm-slash-placeholder"
    wrap.style.pointerEvents = "none"
    wrap.setAttribute("aria-hidden", "true")
    wrap.textContent = slashCommandPlaceholderText
    return wrap
  }

  ignoreEvent() {
    return false
  }

  eq() {
    return true
  }
}

const slashPlaceholderWidget = new SlashCommandPlaceholder()

/** Decorations for an empty caret line, or none when the line has content. */
export const slashCommandPlaceholderDecorations = (
  state: EditorState
): DecorationSet => {
  if (state.readOnly) return Decoration.none
  const selection = state.selection.main
  if (!selection.empty) return Decoration.none
  const line = state.doc.lineAt(selection.head)
  if (line.length > 0) return Decoration.none
  return Decoration.set([
    Decoration.widget({
      widget: slashPlaceholderWidget,
      side: 1,
    }).range(line.from),
  ])
}

/** Ghost text on the empty line under the caret. */
export const slashCommandPlaceholder = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet

    constructor(view: EditorView) {
      this.decorations = slashCommandPlaceholderDecorations(view.state)
    }

    update(update: ViewUpdate) {
      if (update.docChanged || update.selectionSet || update.viewportChanged) {
        this.decorations = slashCommandPlaceholderDecorations(update.state)
      }
    }
  },
  { decorations: (value) => value.decorations }
)

const blockedNodes = new Set([
  "CodeBlock",
  "FencedCode",
  "ProcessingInstructionBlock",
  "CommentBlock",
  "Link",
  "Image",
  "URL",
  "InlineCode",
])

const applySnippet =
  (template: string) =>
  (view: EditorView, completion: Completion, from: number, to: number) => {
    snippet(template)(view, completion, from, to)
  }

const applyText =
  (text: string, cursorOffset = text.length) =>
  (view: EditorView, completion: Completion, from: number, to: number) => {
    view.dispatch(
      view.state.update({
        changes: { from, to, insert: text },
        selection: { anchor: from + cursorOffset },
        annotations: pickedCompletion.of(completion),
        userEvent: "input.complete",
      })
    )
  }

const item = (
  label: string,
  detail: string,
  apply: Completion["apply"],
  boost = 0
): Completion => ({
  label: `/${label}`,
  detail,
  type: "keyword",
  boost,
  apply,
})

const todoCompletion = item("todo", "To-do card", applyText(todoPrefix), 7)
const slashCompletions: readonly Completion[] = [
  item("bold", "**bold**", applySnippet("**${}**"), 10),
  item("italic", "*italic*", applySnippet("*${}*"), 9),
  item("strikethrough", "~~text~~", applySnippet("~~${}~~")),
  item("highlight", "==text==", applySnippet("==${}==")),
  item("inline-code", "`code`", applySnippet("`${}`")),
  item("superscript", "^text^", applySnippet("^${}^")),
  item("subscript", "~text~", applySnippet("~${}~")),
  item("heading-1", "# Heading", applySnippet("# ${}"), 8),
  item("heading-2", "## Heading", applySnippet("## ${}"), 8),
  item("heading-3", "### Heading", applySnippet("### ${}"), 7),
  item("heading-4", "#### Heading", applySnippet("#### ${}")),
  item("heading-5", "##### Heading", applySnippet("##### ${}")),
  item("heading-6", "###### Heading", applySnippet("###### ${}")),
  item("quote", "> quote", applySnippet("> ${}")),
  item("note", "> [!Note]", applySnippet("> [!Note]\n> ${}")),
  item("tip", "> [!Tip]", applySnippet("> [!Tip]\n> ${}")),
  item("important", "> [!Important]", applySnippet("> [!Important]\n> ${}")),
  item("warning", "> [!Warning]", applySnippet("> [!Warning]\n> ${}")),
  item("caution", "> [!Caution]", applySnippet("> [!Caution]\n> ${}")),
  item("info", ":::info", applySnippet(":::info\n${}\n:::")),
  item("success", ":::success", applySnippet(":::success\n${}\n:::")),
  item("danger", ":::danger", applySnippet(":::danger\n${}\n:::")),
  item("color-warning", ":::warning", applySnippet(":::warning\n${}\n:::")),
  item("bullet-list", "- item", applySnippet("- ${}"), 6),
  item("numbered-list", "1. item", applySnippet("1. ${}"), 5),
  item("alphabetical-list", "a. item", applySnippet("a. ${}")),
  item("task-list", "- [ ] task", applySnippet("- [ ] ${}"), 6),
  item("code-block", "```lang", applySnippet("```${lang}\n${}\n```"), 4),
  item("internal-link","[[Note title]]",applyText("[[]]",2),3),
  item("link-document","Choose a note or plugin document",(view,completion,from,to)=>{
    const pick=view.state.facet(slashMenuPickDocument)
    if(!pick)return
    applyText("")(view,completion,from,to)
    queueMicrotask(()=>pick(view))
  },3),
  item("link", "[text](url)", applySnippet("[${text}](${url})"), 3),
  item("image", "upload image", (view, completion, from, to) => {
    const open = view.state.facet(slashMenuOpenImage)
    view.dispatch(
      view.state.update({
        changes: { from, to, insert: open ? "" : "![image](url)" },
        selection: { anchor: open ? from : from + 8 },
        annotations: pickedCompletion.of(completion),
        userEvent: "input.complete",
      })
    )
    if (open) queueMicrotask(() => open(view))
  }),
  item(
    "table",
    "| Column |",
    applyText("\n| Column | Column |\n| --- | --- |\n|  |  |\n", 3)
  ),
  item("separator", "---", applyText("\n\n---\n\n", 6)),
  item("toc", "[toc]", applyText("[toc]")),
  item("comment", "<!-- -->", applySnippet("<!-- ${} -->")),
  item("time", "> [time=…]", (view, completion, from, to) => {
    const text = `${editingTimeMarkdown()}\n`
    view.dispatch(
      view.state.update({
        changes: { from, to, insert: text },
        selection: { anchor: from + text.length },
        annotations: pickedCompletion.of(completion),
        userEvent: "input.complete",
      })
    )
  }),
]

const slashQuery = /\/([\w-]*)$/

/** True when `/` is a slash-command trigger, not part of a path or URL. */
export const isSlashMenuTrigger = (before: string) =>
  before.length === 0 || /[\s([{]/.test(before)

const inBlockedNode = (context: CompletionContext) => {
  let tree = syntaxTree(context.state).resolveInner(context.pos, -1)
  while (tree && !tree.type.isTop) {
    if (blockedNodes.has(tree.name)) return true
    const parent = tree.parent
    if (!parent) break
    tree = parent
  }
  return false
}

/** IntelliSense-style Markdown inserts activated by typing `/`. */
export const markdownSlashCompletion = (
  context: CompletionContext,
  todos = false
): CompletionResult | null => {
  const match = context.matchBefore(slashQuery)
  if (!match) return null
  const before =
    match.from === 0 ? "" : context.state.sliceDoc(match.from - 1, match.from)
  if (!isSlashMenuTrigger(before)) return null
  if (inBlockedNode(context)) return null

  return {
    from: match.from,
    to: match.to,
    options: todos && match.from === context.state.doc.lineAt(match.from).from
      ? [todoCompletion, ...slashCompletions]
      : slashCompletions,
    validFor: /^\/[\w-]*$/,
  }
}

export const slashMenuCompletions = slashCompletions

// CodeMirror matches pending results by source identity across transactions.
export function slashMenuLanguageData(todosEnabled: () => boolean) {
  const autocomplete = (context: CompletionContext) =>
    markdownSlashCompletion(context, todosEnabled())
  return EditorState.languageData.of(() => [{ autocomplete }])
}
