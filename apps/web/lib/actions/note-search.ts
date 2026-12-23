export type NoteHit = {
  id: string
  excerpt?: { before: string; match: string; after: string }
  score: number
}

export const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim()

// Allow one substitution, insertion, deletion or adjacent transposition.
function near(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  if (a.length !== b.length)
    return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1)
  return (
    a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
  )
}

export function wordScore(token: string, word: string) {
  if (word === token) return 1
  if (word.startsWith(token)) return 0.94
  if (word.includes(token)) return 0.85
  if (token.length >= 4 && near(token, word)) return 0.8
  if (token.length < 3 || token.length > word.length) return 0
  let last = -1
  let first = -1
  let adjacent = 0
  for (let i = 0; i < token.length; i++) {
    const next = word.indexOf(token[i], last + 1)
    if (next < 0) return 0
    if (!i) first = next
    else if (next === last + 1) adjacent++
    last = next
  }
  return (
    (0.45 * token.length) / (last - first + 1) +
    (first === 0 ? 0.15 : 0) +
    (0.15 * adjacent) / token.length
  )
}
