import type { Extension } from "@codemirror/state"
import { Compartment } from "@codemirror/state"
import { EditorView } from "@codemirror/view"
import {
  yCollab,
  yRemoteSelections,
  yRemoteSelectionsTheme,
  ySyncFacet,
  YSyncConfig,
} from "y-codemirror.next"

import type { CollabSession } from "@/lib/collab/provider"

export const richRemoteCompartment = new Compartment()

/** Beat y-codemirror's baseTheme `fontFamily: serif` (global CSS loses to CM themes). */
export const collabCaretTheme = EditorView.theme({
  ".cm-ySelectionInfo": {
    top: "-1.35em",
    fontFamily: "var(--font-sans, system-ui), ui-sans-serif, sans-serif",
    fontSize: "0.6875rem",
    fontWeight: "600",
    fontStyle: "normal",
    lineHeight: "1",
    letterSpacing: "0.01em",
    padding: "0.2rem 0.4rem",
    borderRadius: "0.375rem",
    boxShadow: "0 1px 2px color-mix(in oklch, black 18%, transparent)",
  },
})

/** Bind Yjs to the source editor (doc sync, undo, and remote carets). */
export const collabSourceExtensions = (session: CollabSession): Extension[] => [
  yCollab(session.ytext, session.awareness, { undoManager: session.undoManager }),
  collabCaretTheme,
]

/** Awareness carets for the rich pane (enabled while it is focused). */
export const richRemoteExtensions = (session: CollabSession): Extension[] => {
  const config = new YSyncConfig(session.ytext, session.awareness)
  return [ySyncFacet.of(config), yRemoteSelectionsTheme, collabCaretTheme, yRemoteSelections]
}
