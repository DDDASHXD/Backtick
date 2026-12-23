import type { Root, Text } from "mdast"
import { nameToEmoji } from "gemoji"
import { visit } from "unist-util-visit"

/** Older cheat-sheet names still used by HackMD / markdown-it-emoji. */
export const emojiShortcodeAliases: Record<string, string> = {
  radioactive_sign: "radioactive",
}

const aliases = emojiShortcodeAliases

const shortcode = /:([+a-z0-9_-]+):/gi

export const emojiFromShortcode = (name: string) =>
  nameToEmoji[name] ?? nameToEmoji[aliases[name] ?? ""]

/** Expand GitHub-style emoji shortcodes (`:warning:`) to Unicode. */
export const expandEmojiShortcodes = (text: string) =>
  text.replace(shortcode, (match, name: string) => {
    const emoji = emojiFromShortcode(name)
    return emoji ?? match
  })

export const EMOJI_SHORTCODE = shortcode

/** Turn `:shortcode:` phrases into emoji characters (HackMD-compatible). */
export const remarkEmoji = () => {
  return (tree: Root) => {
    visit(tree, "text", (node: Text) => {
      node.value = expandEmojiShortcodes(node.value)
    })
  }
}
