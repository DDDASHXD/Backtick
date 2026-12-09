import { isolateHistory } from "@codemirror/commands"
import {
  Transaction,
  type Annotation,
  type AnnotationType,
  type StateCommand,
} from "@codemirror/state"
import type { EditorView } from "@codemirror/view"

export type EditorPane = "source" | "rich"
type Peer = Pick<EditorView, "state" | "update">

// Each view owns its selection and extensions. The source state owns history
// and is the only one that reports document changes to autosave.
export const linkedEditors = (onDocChange: (markdown: string) => void) => {
  let source: Peer | undefined
  let rich: Peer | undefined

  const sameDoc = (a: Transaction["startState"]["doc"], b: Transaction["startState"]["doc"]) =>
    a === b || (a.length === b.length && a.toString() === b.toString())

  const dispatch = (
    pane: EditorPane,
    transactions: readonly Transaction[],
    restoreRichSelection = false,
  ) => {
    const origin = pane === "source" ? source : rich
    const target = pane === "source" ? rich : source
    if (!origin || !target) return

    // yCollab / awareness can emit transactions against a stale doc after a remount.
    // Fall back to a full replace so the linked pane never applies invalid positions.
    const originDoc = origin.state.doc
    const compatible = transactions.every((tr) => sameDoc(tr.startState.doc, originDoc))
    if (!compatible) {
      const next = transactions.at(-1)?.newDoc.toString()
      if (next === undefined || next === originDoc.toString()) return
      const sync = {
        changes: { from: 0, to: originDoc.length, insert: next },
        annotations: Transaction.addToHistory.of(false),
      }
      origin.update([origin.state.update(sync)])
      target.update([target.state.update({
        changes: { from: 0, to: target.state.doc.length, insert: next },
        annotations: Transaction.addToHistory.of(false),
      })])
      if (source) onDocChange(source.state.doc.toString())
      return
    }

    const mirrored: Transaction[] = []
    let state = target.state
    const append = (tr: Transaction) => {
      mirrored.push(tr)
      state = tr.state
    }

    for (const tr of transactions) {
      if (!tr.docChanged && !restoreRichSelection) continue
      if (!sameDoc(state.doc, tr.startState.doc)) {
        append(
          state.update({
            changes: { from: 0, to: state.doc.length, insert: tr.newDoc.toString() },
            selection: pane === "rich" || restoreRichSelection ? tr.newSelection : undefined,
            annotations: Transaction.addToHistory.of(false),
            filter: false,
          }),
        )
        continue
      }
      if (pane === "rich" && !state.selection.eq(tr.startState.selection)) {
        // History captures the selection before the change, including edits
        // that started in the rich pane rather than the history-owning pane.
        append(
          state.update({
            selection: tr.startState.selection,
            annotations: Transaction.addToHistory.of(false),
          }),
        )
      }
      const annotations: Annotation<unknown>[] = []
      const copyAnnotation = <T>(type: AnnotationType<T>) => {
        const value = tr.annotation(type)
        if (value !== undefined) annotations.push(type.of(value))
      }
      copyAnnotation(Transaction.userEvent)
      copyAnnotation(Transaction.time)
      copyAnnotation(Transaction.addToHistory)
      copyAnnotation(isolateHistory)
      const copySelection = pane === "rich" || restoreRichSelection
      append(
        state.update({
          changes: tr.changes,
          selection: copySelection ? tr.newSelection : undefined,
          annotations,
          scrollIntoView: restoreRichSelection && tr.scrollIntoView,
          filter: false, // The originating view already applied transaction filters.
        }),
      )
    }
    origin.update(transactions)
    if (mirrored.length) target.update(mirrored)
    if (transactions.some((tr) => tr.docChanged) && source)
      onDocChange(source.state.doc.toString())
  }

  return {
    attach(sourceView: Peer, richView: Peer) {
      source = sourceView
      rich = richView
    },
    dispatch,
    history(command: StateCommand, pane: EditorPane) {
      if (!source) return false
      return command({
        state: source.state,
        dispatch: (tr) => dispatch("source", [tr], pane === "rich"),
      })
    },
  }
}
