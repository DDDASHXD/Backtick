import type { CompletionContext } from "@codemirror/autocomplete"
import { editorToken, searchMenu, type MarkdownOption } from "./markdown-menu"
export { isEmojiMenuTrigger } from "./markdown-menu"
import { gemoji, nameToEmoji } from "gemoji"

import { emojiShortcodeAliases } from "@/lib/markdown-emoji"

const metadata = new Map(gemoji.map((entry) => [entry.emoji, entry]))
const buildCompletions = (): readonly MarkdownOption[] => {
  const seen = new Set<string>()
  const options: MarkdownOption[] = []

  const add = (name: string, emoji: string, boost = 0) => {
    if (seen.has(name)) return
    seen.add(name)
    options.push({
      label: `:${name}:`,
      detail: emoji,
      description: metadata.get(emoji)?.description ?? name,
      tags: metadata.get(emoji)?.tags,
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

export const emojiMenuCompletions = buildCompletions()

export function markdownEmojiCompletion(context: CompletionContext) {
  const token = editorToken(context)
  if (token?.trigger !== ":") return null
  return {
    from: token.from,
    to: context.pos,
    options: searchMenu(emojiMenuCompletions, token.query),
  }
}
