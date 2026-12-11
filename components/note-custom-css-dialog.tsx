"use client";

import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { css } from "@codemirror/lang-css";
import {
  bracketMatching,
  defaultHighlightStyle,
  syntaxHighlighting
} from "@codemirror/language";
import { EditorState } from "@codemirror/state";
import {
  drawSelection,
  EditorView,
  highlightActiveLine,
  keymap,
  lineNumbers
} from "@codemirror/view";
import * as React from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { NOTE_CUSTOM_CSS_LIMIT, scrubCustomCss } from "@/lib/note-custom-css";

export const NoteCustomCssDialog = ({
  open,
  initialCss,
  onClose,
  onSave
}: {
  open: boolean;
  initialCss: string;
  onClose: () => void;
  onSave: (css: string) => Promise<void> | void;
}) => {
  const view = React.useRef<EditorView | null>(null);
  const initialCssRef = React.useRef(initialCss);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");

  React.useEffect(() => {
    initialCssRef.current = initialCss;
  }, [initialCss]);

  React.useEffect(() => {
    if (!open) {
      view.current?.destroy();
      view.current = null;
    }
  }, [open]);

  // Dialog content mounts in a portal after `open` flips; bind the editor when
  // the host node is actually attached.
  const hostRef = React.useCallback((node: HTMLDivElement | null) => {
    if (!node) {
      view.current?.destroy();
      view.current = null;
      return;
    }
    if (view.current) return;
    const editor = new EditorView({
      parent: node,
      state: EditorState.create({
        doc: initialCssRef.current,
        extensions: [
          lineNumbers(),
          highlightActiveLine(),
          drawSelection(),
          history(),
          bracketMatching(),
          syntaxHighlighting(defaultHighlightStyle),
          css(),
          EditorView.lineWrapping,
          keymap.of([...historyKeymap, ...defaultKeymap]),
          EditorView.theme({
            "&": { height: "100%", fontSize: "0.875rem" },
            ".cm-scroller": { overflow: "auto", minHeight: "16rem" },
            ".cm-content": {
              fontFamily: "var(--font-mono, ui-monospace), monospace"
            },
            ".cm-gutters": {
              backgroundColor: "transparent",
              border: "none"
            }
          })
        ]
      })
    });
    view.current = editor;
    queueMicrotask(() => editor.focus());
  }, []);

  const save = async () => {
    const next = scrubCustomCss(view.current?.state.doc.toString() ?? "");
    if (next.length > NOTE_CUSTOM_CSS_LIMIT) {
      setError(
        `CSS must be under ${NOTE_CUSTOM_CSS_LIMIT.toLocaleString()} characters.`
      );
      return;
    }
    setBusy(true);
    setError("");
    try {
      await onSave(next);
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save CSS.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !busy) onClose();
      }}
    >
      <DialogContent
        className="flex max-h-[min(40rem,90vh)] w-full max-w-2xl flex-col gap-3 sm:max-w-2xl"
        showCloseButton={!busy}
      >
        <DialogHeader>
          <DialogTitle>Custom CSS</DialogTitle>
          <DialogDescription>
            Styles apply only to this note&apos;s markdown preview and rich
            editor.
          </DialogDescription>
        </DialogHeader>
        {open ? (
          <div
            ref={hostRef}
            className="min-h-64 flex-1 overflow-hidden rounded-lg border border-border bg-background"
          />
        ) : null}
        {error && (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        )}
        <DialogFooter className="gap-2 sm:justify-end">
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button type="button" disabled={busy} onClick={() => void save()}>
            {busy ? "Saving…" : "Save CSS"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
