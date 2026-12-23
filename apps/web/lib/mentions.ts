export const mentionPattern = /@\(([^\s()@]+@[^\s()@]+)\)/g
export function emailsIn(text: string) {
  return new Set(
    Array.from(text.matchAll(mentionPattern), (m) => m[1].toLowerCase()),
  )
}

// An address within the query can have its own @. Ordinary email typing
// should never open the picker.
export function mentionQuery(prefix: string) {
  return /(?:^|[^\p{L}\p{N}_@])@([^\s@()]*(?:@[^\s@()]*)?(?: [^\s@()]+)* ?)$/u.exec(prefix)?.[1]
}
