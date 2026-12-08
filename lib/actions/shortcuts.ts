import type { ShortcutBinding } from "@/lib/actions/types"
import type { Action } from "@/lib/actions/types"

export const isApplePlatform = () => {
  if (typeof navigator === "undefined") return true
  return /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent)
}

const formatKey = (key: string | undefined) => {
  if (!key) return ""
  if (key === " ") return "Space"
  if (key === "Backspace") return "⌫"
  if (key === "Delete") return "Del"
  if (key === "Escape") return "Esc"
  if (key === "ArrowLeft") return "←"
  if (key === "ArrowRight") return "→"
  if (key === "ArrowUp") return "↑"
  if (key === "ArrowDown") return "↓"
  if (key === "\\") return "\\"
  return key.length === 1 ? key.toUpperCase() : key
}

export const shortcutLabel = (
  binding: ShortcutBinding | undefined,
  apple = isApplePlatform()
) => {
  if (!binding) return ""
  const parts: string[] = []
  if (apple) {
    if (binding.alt) parts.push("⌥")
    if (binding.shift) parts.push("⇧")
    if (binding.primary) parts.push("⌘")
    parts.push(formatKey(binding.key))
    return parts.join("")
  }
  if (binding.primary) parts.push("Ctrl")
  if (binding.alt) parts.push("Alt")
  if (binding.shift) parts.push("Shift")
  parts.push(formatKey(binding.key))
  return parts.filter(Boolean).join("+")
}

export const editorShortcut = (binding: ShortcutBinding) => {
  if (!binding.key) return null
  return [
    binding.primary && "Mod",
    binding.alt && "Alt",
    binding.shift && "Shift",
    binding.key,
  ].filter(Boolean).join("-")
}

const keyMatches = (event: KeyboardEvent, binding: ShortcutBinding) => {
  if (binding.code) return event.code === binding.code
  if (!binding.key) return true
  if (event.key.toLowerCase() === binding.key.toLowerCase()) return true
  if (/^[a-z]$/i.test(binding.key) && event.code === `Key${binding.key.toUpperCase()}`) {
    return true
  }
  if (/^\d$/.test(binding.key) && event.code === `Digit${binding.key}`) return true
  return false
}

const modifiersMatch = (event: KeyboardEvent, binding: ShortcutBinding) => {
  const apple = isApplePlatform()
  const primary = apple ? event.metaKey || event.ctrlKey : event.ctrlKey
  if (primary !== Boolean(binding.primary)) return false
  if (event.shiftKey !== Boolean(binding.shift)) return false
  if (event.altKey !== Boolean(binding.alt)) return false
  if (!apple && event.metaKey && !event.ctrlKey) return false
  return true
}

const score = (binding: ShortcutBinding) =>
  (binding.primary ? 4 : 0) + (binding.shift ? 2 : 0) + (binding.alt ? 1 : 0)

export const matchingShortcutActions = (event: KeyboardEvent, actions: Action[]) =>
  actions
    .filter((action) => action.shortcutActive)
    .map((action) => {
      const binding = action.shortcut?.find(
        (item) => modifiersMatch(event, item) && keyMatches(event, item)
      )
      return binding ? { action, score: score(binding) } : null
    })
    .filter((item): item is { action: Action; score: number } => Boolean(item))
    .sort((a, b) => b.score - a.score)
    .map((item) => item.action)

export const isTypingTarget = (target: EventTarget | null) => {
  if (!(target instanceof HTMLElement)) return false
  return (
    target.isContentEditable ||
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT" ||
    Boolean(target.closest(".cm-editor"))
  )
}
