import {
  type Completion,
  type CompletionContext,
  type CompletionResult,
} from "@codemirror/autocomplete"
import { syntaxTree } from "@codemirror/language"
import { gemoji, nameToEmoji } from "gemoji"

import { emojiShortcodeAliases } from "@/lib/markdown-emoji"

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

const emojiQuery = /:([+a-z0-9_-]*)$/i

const buildCompletions = (): readonly Completion[] => {
  const seen = new Set<string>()
  const options: Completion[] = []

  const add = (name: string, emoji: string, boost = 0) => {
    if (seen.has(name)) return
    seen.add(name)
    options.push({
      label: `:${name}:`,
      detail: emoji,
      type: "constant",
      boost,
      apply: `:${name}:`,
    })
  }

  for (const entry of gemoji) {
    const boost = entry.category === "Smileys & Emotion" ? 2 : 0
    for (const name of entry.names) {
      add(name, entry.emoji, boost)
    }
  }

  for (const [alias, target] of Object.entries(emojiShortcodeAliases)) {
    const emoji = nameToEmoji[target]
    if (emoji) add(alias, emoji)
  }

  return options
}

const emojiCompletions = buildCompletions()

/**
 * True when `:` starts a shortcode (not `http:`, `12:30`, or the closing
 * colon of an already finished `:name:`).
 */
export const isEmojiMenuTrigger = (before: string) =>
  before.length === 0 || !/[+a-z0-9_-]/i.test(before)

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

/** IntelliSense-style `:shortcode:` inserts activated by typing `:`. */
export const markdownEmojiCompletion = (
  context: CompletionContext
): CompletionResult | null => {
  const match = context.matchBefore(emojiQuery)
  if (!match) return null
  const before =
    match.from === 0 ? "" : context.state.sliceDoc(match.from - 1, match.from)
  if (!isEmojiMenuTrigger(before)) return null
  if (inBlockedNode(context)) return null

  return {
    from: match.from,
    to: match.to,
    options: emojiCompletions,
    validFor: /^:[+a-z0-9_-]*$/i,
  }
}

export const emojiMenuCompletions = emojiCompletions
