import { isolateHistory } from "@codemirror/commands"
import {
  Prec,
  StateEffect,
  StateField,
  Transaction,
  type EditorState,
} from "@codemirror/state"
import { EditorView } from "@codemirror/view"

const startDrop = StateEffect.define<{ id: symbol; position: number }>()
const endDrop = StateEffect.define<symbol>()

export const imageDropPositions = StateField.define<
  ReadonlyMap<symbol, number>
>({
  create: () => new Map(),
  update: (positions, tr) => {
    if (!positions.size && !tr.effects.some((effect) => effect.is(startDrop)))
      return positions
    const mapped = new Map(positions)
    if (tr.docChanged) {
      for (const [id, position] of mapped)
        mapped.set(id, tr.changes.mapPos(position, 1))
    }
    for (const effect of tr.effects) {
      if (effect.is(startDrop))
        mapped.set(effect.value.id, effect.value.position)
      else if (effect.is(endDrop)) mapped.delete(effect.value)
    }
    return mapped
  },
})

export const beginImageDrop = (id: symbol, position: number) => ({
  effects: startDrop.of({ id, position }),
  annotations: Transaction.addToHistory.of(false),
})

export const finishImageDrop = (
  state: EditorState,
  id: symbol,
  urls: string[],
) => {
  const position = state.field(imageDropPositions).get(id)
  const effects = endDrop.of(id)
  if (position === undefined || !urls.length)
    return { effects, annotations: Transaction.addToHistory.of(false) }
  return {
    effects,
    changes: {
      from: position,
      insert: urls.map((url) => `![image](${url})`).join("\n"),
    },
    annotations: [
      isolateHistory.of("full"),
      Transaction.userEvent.of("input.drop"),
    ],
  }
}

export const isImageDropFile = (file: Pick<File, "name" | "type">) =>
  file.type.startsWith("image/") || /\.(png|jpe?g|gif|webp)$/i.test(file.name)

export const imageDropHandlers = (
  onDrop: (view: EditorView, position: number, files: File[]) => void,
) =>
  Prec.high(
    EditorView.domEventHandlers({
      dragover(event) {
        const transfer = event.dataTransfer
        if (
          !transfer ||
          !Array.from(transfer.items).some(
            ({ kind, type }) =>
              kind === "file" &&
              (!type ||
                type === "application/octet-stream" ||
                type.startsWith("image/")),
          )
        )
          return false
        transfer.dropEffect = "copy"
        return true
      },
      drop(event, view) {
        const files = Array.from(event.dataTransfer?.files ?? []).filter(
          isImageDropFile,
        )
        if (!files.length) return false
        if (!view.state.readOnly)
          onDrop(
            view,
            view.posAtCoords({ x: event.clientX, y: event.clientY }, false),
            files,
          )
        return true
      },
    }),
  )
