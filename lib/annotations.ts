export type Anchor = {
  quote: string
  from?: number
  before?: string
  after?: string
  key?: string
}
export const reactions = [
  "👍",
  "❤️",
  "😂",
  "🎉",
  "😮",
  "😢",
  "👀",
  "🚀",
  "✅",
  "🙏",
  "🔥",
  "💡",
] as const
export type Reaction = (typeof reactions)[number]
export type Message = {
  reactions?: Partial<Record<Reaction, string[]>>
  id: string
  userId: string
  name: string
  avatarUrl?: string
  body: string
  time: number
}
export type Thread = {
  id: string
  anchor: Anchor
  messages: Message[]
  resolved: boolean
}
export type Change =
  | { type: "create"; anchor: Anchor; body: string }
  | {
      type: "react"
      id: string
      messageId: string
      emoji: Reaction
      add: boolean
    }
  | { type: "reply"; id: string; body: string }
  | { type: "resolve"; id: string; resolved: boolean }
  | { type: "delete"; id: string; messageId: string }
  | { type: "edit"; id: string; messageId: string; body: string }

export function validAnchor(a: Anchor) {
  return (
    !!a &&
    typeof a.quote === "string" &&
    !!a.quote.trim() &&
    a.quote.length <= 10000 &&
    (a.from === undefined || (Number.isSafeInteger(a.from) && a.from >= 0)) &&
    [a.before, a.after, a.key].every(
      (v) => v === undefined || (typeof v === "string" && v.length <= 512),
    )
  )
}

export function anchorAt(text: string, from: number, to: number): Anchor {
  return {
    from,
    quote: text.slice(from, to),
    before: text.slice(Math.max(0, from - 40), from),
    after: text.slice(to, to + 40),
  }
}

// Use surrounding text to distinguish repeats after insertions or a reload.
export function locate(text: string, a: Anchor) {
  if (a.from === undefined || !a.quote) return -1
  const { quote, before = "", after = "" } = a
  const exact = text.indexOf(before + quote + after)
  if (exact >= 0 && text.indexOf(before + quote + after, exact + 1) < 0)
    return exact + before.length
  let best = -1,
    score = -1
  for (let i = text.indexOf(quote); i >= 0; i = text.indexOf(quote, i + 1)) {
    let left = 0,
      right = 0
    while (
      left < before.length &&
      text[i - left - 1] === before[before.length - left - 1]
    )
      left++
    while (
      right < after.length &&
      text[i + quote.length + right] === after[right]
    )
      right++
    const rank = left + right + 1 / (1 + Math.abs(i - a.from))
    if (rank > score) {
      best = i
      score = rank
    }
  }
  return best
}
