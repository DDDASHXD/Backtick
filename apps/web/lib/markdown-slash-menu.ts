import {
  type Completion,
  type CompletionContext,
  pickedCompletion,
  snippet,
} from "@codemirror/autocomplete"
import { editorToken, searchMenu, type MarkdownOption } from "./markdown-menu"
export { isSlashMenuTrigger } from "./markdown-menu"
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

export const slashMenuPickDocument = Facet.define<
  (view: EditorView) => void,
  ((view: EditorView) => void) | undefined
>({ combine: (handlers) => handlers[0] })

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

function command(
  name: string,
  description: string,
  detail: string,
  template: string,
  boost = 0,
  inline = false,
  apply: Completion["apply"] = snippet(template)
): MarkdownOption {
  return {
    label: "/" + name,
    description,
    detail,
    template,
    boost,
    inline,
    apply,
  }
}

function inline(
  name: string,
  description: string,
  syntax: string,
  template: string,
  boost = 0,
  apply?: Completion["apply"]
) {
  return command(name, description, syntax, template, boost, true, apply)
}

const todoCompletion = command(
  "todo",
  "Create a to-do card",
  todoPrefix,
  todoPrefix,
  7,
  false,
  applyText(todoPrefix)
)
export const slashMenuCompletions: readonly MarkdownOption[] = [
  inline("bold", "Add strong emphasis", "**bold**", "**${}**", 10),
  inline("italic", "Emphasize text", "*italic*", "*${}*", 9),
  inline("strikethrough", "Cross out text", "~~text~~", "~~${}~~"),
  inline("highlight", "Mark text with color", "==text==", "==${}=="),
  inline("inline-code", "Format a code span", "`code`", "`${}`"),
  inline("superscript", "Raise text above the line", "^text^", "^${}^"),
  inline("subscript", "Lower text below the line", "~text~", "~${}~"),
  ...[1, 2, 3, 4, 5, 6].map((level) => {
    const prefix = "#".repeat(level) + " "
    return command(
      "heading-" + level,
      "Section title (H" + level + ")",
      prefix + "Heading",
      prefix + "${}",
      level <= 2 ? 8 : level === 3 ? 7 : 0
    )
  }),
  command("quote", "Insert a blockquote", "> quote", "> ${}"),
  ...["Note", "Tip", "Important", "Warning", "Caution"].map((kind) => {
    const syntax = "> [!" + kind + "]"
    return command(
      kind.toLowerCase(),
      kind + " callout",
      syntax,
      syntax + "\n> ${}"
    )
  }),
  ...["info", "success", "danger", "warning"].map((kind) => {
    const syntax = ":::" + kind
    return command(
      kind === "warning" ? "color-warning" : kind,
      "Colored " + kind + " block",
      syntax,
      syntax + "\n${}\n:::"
    )
  }),
  command("bullet-list", "Start an unordered list", "- item", "- ${}", 6),
  command("numbered-list", "Start an ordered list", "1. item", "1. ${}", 5),
  command("alphabetical-list", "List items with letters", "a. item", "a. ${}"),
  command("task-list", "Create a checklist", "- [ ] task", "- [ ] ${}", 6),
  command(
    "code-block",
    "Insert a fenced code block",
    "```lang",
    "```${lang}\n${}\n```",
    4
  ),
  inline(
    "internal-link",
    "Reference a note by title",
    "[[Note title]]",
    "[[${}]]",
    3,
    applyText("[[]]", 2)
  ),
  command(
    "link-document",
    "Choose a note or plugin document",
    "[[…]]",
    "",
    3,
    false,
    (view, completion, from, to) => {
      const pick = view.state.facet(slashMenuPickDocument)
      if (!pick) return
      applyText("")(view, completion, from, to)
      queueMicrotask(() => pick(view))
    }
  ),
  inline("link", "Insert a hyperlink", "[text](url)", "[${text}](${url})", 3),
  inline(
    "image",
    "Upload or link an image",
    "![image](url)",
    "![${image}](${url})",
    0,
    (view, completion, from, to) => {
      const open = view.state.facet(slashMenuOpenImage)
      if (!open)
        return snippet("![${image}](${url})")(view, completion, from, to)
      applyText("")(view, completion, from, to)
      queueMicrotask(() => open(view))
    }
  ),
  command(
    "table",
    "Insert rows and columns",
    "| Column |",
    "\n| ${Column} | Column |\n| --- | --- |\n|  |  |\n"
  ),
  command("separator", "Insert a horizontal rule", "---", "\n\n---\n\n"),
  command("toc", "Generate a table of contents", "[toc]", "[toc]"),
  inline("comment", "Hide an HTML comment", "<!-- -->", "<!-- ${} -->"),
  command(
    "time",
    "Insert the current timestamp",
    "> [time=…]",
    "",
    0,
    false,
    (view, completion, from, to) => {
      applyText(editingTimeMarkdown() + "\n")(view, completion, from, to)
    }
  ),
]

export function markdownSlashCompletion(
  context: CompletionContext,
  todos = false
) {
  const token = editorToken(context)
  if (token?.trigger !== "/") return null
  const { from, query } = token
  const options = context.state.facet(slashMenuPickDocument)
    ? [...slashMenuCompletions]
    : slashMenuCompletions.filter((item) => item.label !== "/link-document")
  if (todos && from === context.state.doc.lineAt(from).from)
    options.unshift(todoCompletion)
  return { from, to: context.pos, options: searchMenu(options, query) }
}
