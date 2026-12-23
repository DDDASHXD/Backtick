import { Facet, StateEffect, StateField } from "@codemirror/state"
import { Decoration, EditorView, type DecorationSet } from "@codemirror/view"
import { anchorAt, locate } from "@/lib/annotations"
import type { useComments } from "./note-comments"

type Api = NonNullable<ReturnType<typeof useComments>>
export const commentApi = Facet.define<Api>()
const replace = StateEffect.define<DecorationSet>()
const field = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(marks, tr) {
    for (const effect of tr.effects) if (effect.is(replace)) return effect.value
    return marks.map(tr.changes)
  },
  provide: (f) => EditorView.decorations.from(f),
})

export function commentExtensions(api: Api) {
  function offer(view: EditorView) {
    const { from, to, head, empty } = view.state.selection.main
    if (!view.hasFocus) return
    if (empty) return api.dismissOffer()
    api.offer(anchorAt(view.state.doc.toString(), from, to), () => {
      if (!view.dom.isConnected) return null
      const end = view.coordsAtPos(head, head === from ? 1 : -1)
      if (!end) return null
      const start = view.coordsAtPos(head === from ? to : from)
      const rect =
        start && Math.abs(start.top - end.top) < 2
          ? {
              ...end,
              left: Math.min(start.left, end.left),
              right: Math.max(start.right, end.right),
              top: end.top,
              bottom: end.bottom,
            }
          : end
      return rect
    })
  }
  return [
    field,
    commentApi.of(api),
    EditorView.updateListener.of(({ view, selectionSet, focusChanged }) => {
      if ((selectionSet || focusChanged) && view.hasFocus) offer(view)
    }),
    EditorView.domEventHandlers({
      pointerup(_, view) {
        requestAnimationFrame(() => offer(view))
      },
      click(e, view) {
        const id = (e.target as Element).closest<HTMLElement>(
          "[data-annotation]",
        )?.dataset.annotation
        if (id && view.state.selection.main.empty) api.open(id)
      },
    }),
  ]
}

export function connectComments(api: Api, views: EditorView[]) {
  const unsubscribe = api.subscribe((threads, active) => {
    const text = views[0].state.doc.toString()
    // CodeMirror maps the existing ranges through edits, including edits
    // inside a quote. Preserve those ranges when the sidebar changes state.
    const mapped = new Map<string, { from: number; to: number }>()
    for (
      const cursor = views[0].state.field(field).iter();
      cursor.value;
      cursor.next()
    ) {
      mapped.set(cursor.value.spec.attributes["data-annotation"], {
        from: cursor.from,
        to: cursor.to,
      })
    }
    const marks = Decoration.set(
      threads.flatMap(({ id, anchor, resolved }) => {
        if (resolved && active !== id) return []
        const range = mapped.get(id)
        const from = range?.from ?? locate(text, anchor)
        if (from < 0) return []
        return [
          Decoration.mark({
            anchor,
            class:
              "note-comment-mark" +
              (id === active ? " note-comment-mark-active" : ""),
            attributes: { "data-annotation": id },
          }).range(from, range?.to ?? from + anchor.quote.length),
        ]
      }),
      true,
    )
    for (const view of views) view.dispatch({ effects: replace.of(marks) })
  })
  const off = api.onNavigate((anchor) => {
    for (const view of views) {
      let pos = -1
      for (
        const cursor = view.state.field(field).iter();
        cursor.value;
        cursor.next()
      ) {
        if (cursor.value.spec.anchor === anchor) {
          pos = cursor.from
          break
        }
      }
      if (pos < 0) pos = locate(view.state.doc.toString(), anchor)
      if (pos >= 0)
        view.dispatch({
          effects: EditorView.scrollIntoView(pos, { y: "center" }),
        })
    }
  })
  return () => {
    unsubscribe()
    off()
  }
}
