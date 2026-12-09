export const editorViewModes = [
  "split",
  "editor",
  "preview",
  "book",
  "slide",
] as const

export type ViewMode = (typeof editorViewModes)[number]

export const editorViewLabels: Record<ViewMode, string> = {
  split: "Split",
  editor: "Edit",
  preview: "Preview",
  book: "Book",
  slide: "Slides",
}

export const isEditingView = (mode: ViewMode | undefined) =>
  mode === "split" || mode === "editor" || mode === "preview"
