import { indentLess, indentMore } from "@codemirror/commands"
import { insertNewlineContinueMarkup } from "@codemirror/lang-markdown"
import {
  getIndentUnit,
  indentString,
  indentUnit,
} from "@codemirror/language"
import {
  ChangeSet,
  EditorSelection,
  countColumn,
  type ChangeSpec,
  type EditorState,
  type StateCommand,
  type Text,
} from "@codemirror/state"
import type { KeyBinding } from "@codemirror/view"

const orderedListLine = /^( *)(\d+|[A-Za-z])([.)])(\s+)(.*)$/

export type OrderedMarkerKind = "decimal" | "lower-alpha" | "upper-alpha"

export type OrderedListLine = {
  indent: number
  token: string
  kind: OrderedMarkerKind
  value: number
  marker: string
  gap: string
  content: string
}

export const orderedMarkerKind = (token: string): OrderedMarkerKind | null => {
  if (/^\d+$/.test(token)) return "decimal"
  if (/^[a-z]$/.test(token)) return "lower-alpha"
  if (/^[A-Z]$/.test(token)) return "upper-alpha"
  return null
}

export const orderedMarkerValue = (
  token: string,
  kind: OrderedMarkerKind,
): number => {
  if (kind === "decimal") return Number(token)
  return token.toLowerCase().charCodeAt(0) - 96
}

export const formatOrderedMarker = (
  value: number,
  kind: OrderedMarkerKind,
): string => {
  if (kind === "decimal") return String(value)
  const clamped = Math.min(Math.max(value, 1), 26)
  const letter = String.fromCharCode(96 + clamped)
  return kind === "upper-alpha" ? letter.toUpperCase() : letter
}

export const parseOrderedListLine = (
  text: string,
): OrderedListLine | null => {
  const match = orderedListLine.exec(text)
  if (!match) return null
  const kind = orderedMarkerKind(match[2])
  if (!kind) return null
  // Uppercase A. titles usually use one space; require a real list gap of
  // at least one space and keep single-letter markers only.
  if (kind !== "decimal" && match[2].length !== 1) return null
  return {
    indent: match[1].length,
    token: match[2],
    kind,
    value: orderedMarkerValue(match[2], kind),
    marker: match[3],
    gap: match[4],
    content: match[5],
  }
}

/** Restart numbering per indent level; keep decimal vs a./A. style. */
export const renumberOrderedListChanges = (doc: Text): ChangeSpec[] => {
  const changes: ChangeSpec[] = []
  const stack: { indent: number; kind: OrderedMarkerKind; next: number }[] = []

  for (let number = 1; number <= doc.lines; number++) {
    const line = doc.line(number)
    const parsed = parseOrderedListLine(line.text)
    if (!parsed) {
      if (line.text.trim() !== "") stack.length = 0
      continue
    }

    while (stack.length && stack[stack.length - 1].indent > parsed.indent)
      stack.pop()

    let expected: number
    const top = stack[stack.length - 1]
    let kind = parsed.kind
    if (top && top.indent === parsed.indent) {
      expected = top.next
      kind = top.kind
      top.next += 1
    } else {
      expected = 1
      stack.push({ indent: parsed.indent, kind, next: 2 })
    }

    const nextToken = formatOrderedMarker(expected, kind)
    if (nextToken === parsed.token) continue
    const from = line.from + parsed.indent
    changes.push({
      from,
      to: from + parsed.token.length,
      insert: nextToken,
    })
  }

  return changes
}

const selectedLinesTouchOrderedList = (state: EditorState) => {
  for (const range of state.selection.ranges) {
    const start = state.doc.lineAt(range.from).number
    const end = state.doc.lineAt(range.to).number
    for (let number = start; number <= end; number++) {
      if (parseOrderedListLine(state.doc.line(number).text)) return true
    }
  }
  return false
}

const forSelectedLines = (
  state: EditorState,
  each: (line: ReturnType<Text["line"]>) => void,
) => {
  const seen = new Set<number>()
  for (const range of state.selection.ranges) {
    const start = state.doc.lineAt(range.from).number
    const end = state.doc.lineAt(range.to).number
    for (let number = start; number <= end; number++) {
      if (seen.has(number)) continue
      seen.add(number)
      each(state.doc.line(number))
    }
  }
}

const indentSelectedLines = (state: EditorState): ChangeSpec[] => {
  const insert = state.facet(indentUnit)
  const changes: ChangeSpec[] = []
  forSelectedLines(state, (line) => {
    changes.push({ from: line.from, insert })
  })
  return changes
}

const dedentSelectedLines = (state: EditorState): ChangeSpec[] => {
  const changes: ChangeSpec[] = []
  forSelectedLines(state, (line) => {
    const space = /^\s*/.exec(line.text)?.[0] ?? ""
    if (!space) return
    const col = countColumn(space, state.tabSize)
    const insert = indentString(state, Math.max(0, col - getIndentUnit(state)))
    let keep = 0
    while (
      keep < space.length &&
      keep < insert.length &&
      space.charCodeAt(keep) === insert.charCodeAt(keep)
    )
      keep++
    changes.push({
      from: line.from + keep,
      to: line.from + space.length,
      insert: insert.slice(keep),
    })
  })
  return changes
}

const applyIndentThenRenumber = (
  state: EditorState,
  indentChanges: ChangeSpec[],
  userEvent: string,
  dispatch: (tr: ReturnType<EditorState["update"]>) => void,
) => {
  const indentSet = ChangeSet.of(indentChanges, state.doc.length)
  const indentedDoc = indentSet.apply(state.doc)
  const renumberSet = ChangeSet.of(
    renumberOrderedListChanges(indentedDoc),
    indentedDoc.length,
  )
  const changes = indentSet.compose(renumberSet)
  dispatch(
    state.update({
      changes,
      selection: state.selection.map(changes),
      userEvent,
      scrollIntoView: true,
    }),
  )
  return true
}

/** Tab: indent list items and restart nested ordered markers. */
export const indentOrderedListMore: StateCommand = ({ state, dispatch }) => {
  if (state.readOnly) return false
  if (!selectedLinesTouchOrderedList(state))
    return indentMore({ state, dispatch })
  return applyIndentThenRenumber(
    state,
    indentSelectedLines(state),
    "input.indent",
    dispatch,
  )
}

/** Shift-Tab: outdent list items and renumber ordered markers. */
export const indentOrderedListLess: StateCommand = ({ state, dispatch }) => {
  if (state.readOnly) return false
  if (!selectedLinesTouchOrderedList(state))
    return indentLess({ state, dispatch })
  const indentChanges = dedentSelectedLines(state)
  if (!indentChanges.length) return false
  return applyIndentThenRenumber(
    state,
    indentChanges,
    "delete.dedent",
    dispatch,
  )
}

/**
 * Continue a./A. lists on Enter. Numeric lists stay on CodeMirror's
 * insertNewlineContinueMarkup.
 */
export const continueAlphabeticalList: StateCommand = ({ state, dispatch }) => {
  if (state.readOnly) return false
  let handled = false
  const changes = state.changeByRange((range) => {
    if (!range.empty) return { range }
    const line = state.doc.lineAt(range.from)
    const parsed = parseOrderedListLine(line.text)
    if (!parsed || parsed.kind === "decimal") return { range }
    const markEnd =
      line.from +
      parsed.indent +
      parsed.token.length +
      parsed.marker.length +
      parsed.gap.length
    if (range.from < markEnd) return { range }

    const emptyItem = !parsed.content.trim() && range.from <= line.to
    if (emptyItem) {
      // Dedent one level or clear the marker, matching numeric list Enter.
      if (parsed.indent > 0) {
        const unit = Math.min(parsed.indent, getIndentUnit(state))
        const parentIndent = parsed.indent - unit
        // Find previous sibling/parent marker style at the new indent.
        let parent: OrderedListLine | null = null
        for (let number = line.number - 1; number >= 1; number--) {
          const previous = parseOrderedListLine(state.doc.line(number).text)
          if (!previous) {
            if (state.doc.line(number).text.trim()) break
            continue
          }
          if (previous.indent < parsed.indent) {
            parent = previous
            break
          }
        }
        const kind = parent?.kind ?? parsed.kind
        const next = formatOrderedMarker(
          parent && parent.indent === parentIndent ? parent.value + 1 : 1,
          kind,
        )
        const insert = `${" ".repeat(parentIndent)}${next}${parsed.marker}${parsed.gap}`
        handled = true
        return {
          changes: { from: line.from, to: range.from, insert },
          range: EditorSelection.cursor(line.from + insert.length),
        }
      }
      handled = true
      return {
        changes: { from: line.from, to: range.from, insert: "" },
        range: EditorSelection.cursor(line.from),
      }
    }

    const next = formatOrderedMarker(parsed.value + 1, parsed.kind)
    const insert = `${state.lineBreak}${" ".repeat(parsed.indent)}${next}${parsed.marker}${parsed.gap}`
    handled = true
    return {
      changes: { from: range.from, to: range.from, insert },
      range: EditorSelection.cursor(range.from + insert.length),
    }
  })
  if (!handled) return false
  dispatch(state.update(changes, { scrollIntoView: true, userEvent: "input" }))
  return true
}

export const continueOrderedListOnEnter: StateCommand = (target) =>
  continueAlphabeticalList(target) || insertNewlineContinueMarkup(target)

export const orderedListIndentKeymap: readonly KeyBinding[] = [
  {
    key: "Tab",
    run: indentOrderedListMore,
    shift: indentOrderedListLess,
  },
  { key: "Mod-]", run: indentOrderedListMore },
  { key: "Mod-[", run: indentOrderedListLess },
  { key: "Enter", run: continueOrderedListOnEnter },
]
