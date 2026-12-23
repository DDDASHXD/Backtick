import { ViewPlugin, type ViewUpdate } from "@codemirror/view";
import type { TableCut } from "@/lib/note-tables";

// Keep the cut with the editor when a table scrolls out of the viewport.
export function createTableCut(doc: Document) {
  let pending: TableCut | undefined;
  const listeners = new Set<() => void>();
  function set(cut?: TableCut) {
    if (pending === cut) return;
    pending = cut;
    for (const listener of listeners) listener();
  }
  const cancel = () => set();
  const escape = (event: KeyboardEvent) => {
    if (event.key === "Escape") cancel();
  };
  doc.addEventListener("keydown", escape, true);
  doc.addEventListener("copy", cancel, true);
  doc.addEventListener("cut", cancel, true);
  return {
    set,
    get: () => pending,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    update(update: Pick<ViewUpdate, "docChanged">) {
      if (update.docChanged) cancel();
    },
    destroy() {
      doc.removeEventListener("keydown", escape, true);
      doc.removeEventListener("copy", cancel, true);
      doc.removeEventListener("cut", cancel, true);
    },
  };
}
export const tableCut = ViewPlugin.define((view) =>
  createTableCut(view.dom.ownerDocument),
);
