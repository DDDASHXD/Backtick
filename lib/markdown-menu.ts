import type { Completion, CompletionContext } from "@codemirror/autocomplete"
import { syntaxTree } from "@codemirror/language"

export type MarkdownOption = Completion & {
  description: string
  detail: string
  tags?: string[]
  template?: string
  inline?: boolean
}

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

export const isSlashMenuTrigger = (before: string) =>
  !before || /[\s([{]/.test(before)

export const isEmojiMenuTrigger = (before: string) =>
  !before || !/[+a-z0-9_-]/i.test(before)

// Allow spaces and literal Markdown punctuation, including /:::info.
export function menuToken(prefix: string) {
  const start = Math.max(prefix.lastIndexOf("\n") + 1, prefix.length - 96)
  for (let from = prefix.length - 1; from >= start; from--) {
    const trigger = prefix[from]
    if (trigger !== "/" && trigger !== ":") continue
    const before = prefix.charAt(from - 1)
    const query = prefix.slice(from + 1)
    if (/^\s/.test(query)) return
    if (trigger === "/" && isSlashMenuTrigger(before))
      return { trigger, from, query }
    if (
      trigger === ":" &&
      isEmojiMenuTrigger(before) &&
      before !== ":" &&
      before !== "/" &&
      !query.includes(":")
    ) {
      return { trigger, from, query }
    }
  }
}

export function editorToken(context: CompletionContext) {
  const { state, pos } = context
  const start = Math.max(state.doc.lineAt(pos).from, pos - 97)
  const token = menuToken(state.sliceDoc(start, pos))
  if (!token) return
  const from = start + token.from
  // Check the trigger itself so searching for link or code syntax still works.
  for (
    let node = syntaxTree(state).resolveInner(from + 1, -1);
    !node.type.isTop && node.parent;
    node = node.parent
  ) {
    if (blockedNodes.has(node.name)) return
  }
  return { ...token, from }
}

const normalize = (value: string) =>
  value
    .toLowerCase()
    .replace(/(\w)[-_](?=\w)/g, "$1 ")
    .trim()
const index = new WeakMap<MarkdownOption, { name: string; text: string }>()

export function searchMenu(options: readonly MarkdownOption[], query: string) {
  const raw = query.trim().toLowerCase()
  const needle = normalize(raw) || raw
  const words = needle.split(/\s+/)
  const matches = []
  for (const option of options) {
    let entry = index.get(option)
    if (!entry) {
      const name = normalize(option.label.slice(1).replace(/:$/, ""))
      const text = [
        name,
        option.label,
        option.detail,
        option.description,
        ...(option.tags ?? []),
      ]
        .join(" ")
        .toLowerCase()
      entry = { name, text }
      index.set(option, entry)
    }
    const { name, text } = entry
    const syntax = option.detail.toLowerCase()
    const marker = syntax.match(/^[^a-z0-9\s]+/i)?.[0]
    const rank = !raw
      ? 0
      : name === needle || syntax === raw || marker === raw
        ? 5
        : name.startsWith(needle) || syntax.startsWith(raw)
          ? 4
          : name.includes(needle)
            ? 3
            : text.includes(raw)
              ? 2
              : words.length > 1 && words.every((word) => text.includes(word))
                ? 1
                : -1
    if (rank >= 0)
      matches.push({ option, score: rank * 100 + (option.boost ?? 0) })
  }
  return matches.sort((a, b) => b.score - a.score).map((match) => match.option)
}
