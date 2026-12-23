export const editorViewModes = [
  "split",
  "editor",
  "preview",
  "book",
  "slide",
] as const

export type ViewMode = (typeof editorViewModes)[number]

/** Views that can open a note by default. Book and Slides stay available from the note menu. */
export const defaultEditorViewModes = ["split", "editor", "preview"] as const

export type DefaultEditorView = (typeof defaultEditorViewModes)[number]

export const editorViewLabels: Record<ViewMode, string> = {
  split: "Split",
  editor: "Edit",
  preview: "Preview",
  book: "Book",
  slide: "Slides",
}

export const isEditingView = (mode: ViewMode | "plugin" | undefined) =>
  mode === "split" || mode === "editor" || mode === "preview"

export const isDefaultEditorView = (value: unknown): value is DefaultEditorView =>
  defaultEditorViewModes.some((mode) => mode === value)
