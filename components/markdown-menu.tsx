"use client";

import * as React from "react";
import { CompletionContext } from "@codemirror/autocomplete";
import { Prec } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import {
  markdownSlashCompletion,
  slashMenuCompletions,
} from "@/lib/markdown-slash-menu";
import {
  markdownEmojiCompletion,
  emojiMenuCompletions,
} from "@/lib/markdown-emoji-menu";
import { Button } from "./ui/button";
import { Popover, PopoverContent } from "./ui/popover";

type Row = { label: string; detail?: string; description?: string };
type Menu = {
  anchor: React.ComponentProps<typeof PopoverContent>["anchor"];
  options: readonly Row[];
  index: number;
  pick: (index: number) => void;
};

const descriptions = new Map(
  [...slashMenuCompletions, ...emojiMenuCompletions].map((option) => [
    option.label,
    option.description,
  ]),
);

export function MarkdownMenu({
  menu,
  close,
}: {
  menu: Menu;
  close: () => void;
}) {
  const active = React.useRef<HTMLButtonElement>(null);
  React.useLayoutEffect(() => {
    active.current?.scrollIntoView({ block: "nearest" });
  }, [menu]);
  const first = menu.options[0].label;
  const emoji = first.startsWith(":");
  const commands = first.startsWith("/");
  const title = emoji ? "Emojis" : commands ? "Commands" : "Mention someone";
  return (
    <Popover
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <PopoverContent
        initialFocus={false}
        finalFocus={false}
        anchor={menu.anchor}
        align="start"
        className="w-[min(22rem,92vw)] gap-0 p-1"
      >
        <span role="status" className="sr-only">
          {menu.options[menu.index].label}, {menu.index + 1} of{" "}
          {menu.options.length}
        </span>
        <div
          role="listbox"
          aria-label={title}
          className="max-h-[min(18rem,45dvh,calc(var(--available-height)-0.5rem))] overflow-y-auto overscroll-contain"
        >
          {menu.options.map(({ label, detail, description }, i) => {
            const name =
              commands || emoji
                ? label
                    .slice(1)
                    .replace(/:$/, "")
                    .replace(/(\w)[-_](?=\w)/g, "$1 ")
                : label;
            return (
              <Button
                key={label + "-" + i}
                ref={i === menu.index ? active : undefined}
                type="button"
                variant="ghost"
                tabIndex={-1}
                role="option"
                aria-selected={i === menu.index}
                className="h-auto w-full justify-start gap-2.5 py-2 text-start aria-selected:bg-accent"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => menu.pick(i)}
              >
                {emoji && <span className="text-xl">{detail}</span>}
                <span className="grid min-w-0 flex-1">
                  <span className="truncate first-letter:uppercase">
                    {name}
                  </span>
                  <span className="truncate text-xs font-normal text-muted-foreground">
                    {description ?? descriptions.get(label) ?? detail}
                  </span>
                </span>
                {(commands || emoji) && (
                  <code className="max-w-[44%] truncate rounded bg-muted px-1.5 py-0.5 text-xs font-normal">
                    {emoji ? label : detail}
                  </code>
                )}
              </Button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function nextIndex(index: number, length: number, key: string) {
  return (index + length + (key === "ArrowDown" ? 1 : -1)) % length;
}

function createEditorMenu(set: (menu: Menu | null) => void) {
  let current: Menu | null = null;
  let owner: EditorView | undefined;
  function show(menu: Menu | null) {
    current = menu;
    set(menu);
  }
  function close() {
    show(null);
    owner = undefined;
  }
  function extension(todos: () => boolean = () => false) {
    return [
      Prec.highest(
        keymap.of(
          ["ArrowDown", "ArrowUp", "Enter", "Tab", "Escape"].map((key) => ({
            key,
            run(view) {
              if (!current || owner !== view || view.composing) return false;
              if (key === "Escape") close();
              else if (key === "Tab" || key === "Enter")
                current.pick(current.index);
              else
                show({
                  ...current,
                  index: nextIndex(current.index, current.options.length, key),
                });
              return true;
            },
          })),
        ),
      ),
      EditorView.updateListener.of((update) => {
        const { state, view } = update;
        if (!view.hasFocus) {
          if (owner === view) close();
          return;
        }
        if (!update.docChanged && !update.selectionSet) return;
        const { head, empty } = state.selection.main;
        if (
          !empty ||
          state.readOnly ||
          !update.transactions.some(
            (t) => t.isUserEvent("input.type") || t.isUserEvent("delete"),
          )
        ) {
          if (current) close();
          return;
        }
        const context = new CompletionContext(state, head, false, view);
        const result =
          markdownSlashCompletion(context, todos()) ??
          markdownEmojiCompletion(context);
        if (!result?.options.length) {
          if (current) close();
          return;
        }
        const { from, to, options } = result;
        owner = view;
        show({
          index: 0,
          options: options.slice(0, 60),
          anchor: {
            contextElement: view.contentDOM,
            getBoundingClientRect() {
              const rect = view.coordsAtPos(from);
              return rect
                ? new DOMRect(rect.left, rect.top, 1, rect.bottom - rect.top)
                : new DOMRect();
            },
          },
          pick(index) {
            close();
            if (
              !view.dom.isConnected ||
              view.state.doc !== state.doc ||
              view.state.selection.main.head !== to
            )
              return;
            const option = options[index];
            if (typeof option.apply === "function")
              option.apply(view, option, from, to);
            else {
              const insert = option.apply ?? option.label;
              view.dispatch({
                changes: { from, to, insert },
                selection: { anchor: from + insert.length },
                scrollIntoView: true,
                userEvent: "input.complete",
              });
            }
            view.focus();
          },
        });
      }),
    ];
  }
  return { extension, close };
}

export function useMarkdownMenu() {
  const [menu, set] = React.useState<Menu | null>(null);
  const { extension, close } = React.useMemo(() => createEditorMenu(set), []);
  return {
    extension,
    popup: menu && <MarkdownMenu menu={menu} close={close} />,
  };
}
