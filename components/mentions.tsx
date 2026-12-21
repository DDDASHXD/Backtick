"use client"
import * as React from "react"
import {
  EditorView,
  Decoration,
  WidgetType,
  MatchDecorator,
  ViewPlugin,
  type ViewUpdate,
} from "@codemirror/view"
import { mentionPattern } from "@/lib/mentions"
import type { Person } from "@/lib/todos"
import { Popover, PopoverContent } from "./ui/popover"
import { Button } from "./ui/button"
import { Facet, Prec } from "@codemirror/state"
import { keymap } from "@codemirror/view"
import { mentionQuery } from "@/lib/mentions"

export const mentionPeople = Facet.define<Person[]>()

export const mentionClassName =
  "rounded bg-primary/10 px-1 font-medium text-primary"

class Mention extends WidgetType {
  constructor(readonly person: Person) {
    super()
  }
  eq(other: Mention) {
    return other.person === this.person
  }
  toDOM() {
    const span = document.createElement("span")
    span.textContent = "@" + this.person.name
    span.title = this.person.email
    span.className = mentionClassName
    return span
  }
}
export function renderMentions(parent: HTMLElement, directory: Map<string, Person>) {
  const walker = document.createTreeWalker(parent, NodeFilter.SHOW_TEXT)
  const nodes: Text[] = []
  while (walker.nextNode()) {
    const node = walker.currentNode as Text
    if (node.data.includes("@(") && !node.parentElement?.closest("code, pre"))
      nodes.push(node)
  }
  for (const node of nodes) {
    let start = 0
    const fragment = document.createDocumentFragment()
    for (const match of node.data.matchAll(mentionPattern)) {
      const person = directory.get(match[1].toLowerCase())
      if (!person) continue
      fragment.append(node.data.slice(start, match.index), new Mention(person).toDOM())
      start = match.index + match[0].length
    }
    if (start) node.replaceWith(fragment, node.data.slice(start))
  }
}

export function mentionWidgets(people?: Person[]) {
  if (!people?.length) return []
  const directory = new Map(people.map((p) => [p.email.toLowerCase(), p]))
  const matcher = new MatchDecorator({
    regexp: new RegExp(mentionPattern),
    decoration(match) {
      const p = directory.get(match[1].toLowerCase())
      return p ? Decoration.replace({ widget: new Mention(p) }) : null
    },
  })
  return ViewPlugin.fromClass(
    class {
      decorations
      constructor(view: EditorView) {
        this.decorations = matcher.createDeco(view)
      }
      update(update: ViewUpdate) {
        this.decorations = matcher.updateDeco(update, this.decorations)
      }
    },
    {
      decorations: (p) => p.decorations,
      provide: (plugin) =>
        EditorView.atomicRanges.of(
          (view) => view.plugin(plugin)?.decorations ?? Decoration.none,
        ),
    },
  )
}

type Target = {
  view: EditorView
  from: number
  query: string
  matches: Person[]
  index: number
}
function createPicker(
  people: Person[] | undefined,
  set: (target: Target | null) => void,
) {
  let current: Target | null = null
  function show(next: Target | null) {
    current = next
    set(next)
  }
  function pick(person: Person) {
    const active = current
    if (!active) return
    const { view, from, query } = active
    show(null)
    const to = from + 1 + query.length
    if (!view.dom.isConnected || view.state.sliceDoc(from, to) !== "@" + query)
      return
    const insert = "@(" + person.email + ")"
    view.dispatch({
      changes: { from, to, insert },
      selection: { anchor: from + insert.length },
      scrollIntoView: true,
      userEvent: "input.complete",
    })
    view.focus()
  }
  function move(delta: number) {
    const item = current
    if (!item?.matches.length) return false
    show({
      ...item,
      index: (item.index + delta + item.matches.length) % item.matches.length,
    })
    return true
  }
  function accept() {
    const item = current
    if (!item?.matches.length) return false
    pick(item.matches[item.index])
    return true
  }
  const extension = people?.length
    ? [
        mentionPeople.of(people),
        Prec.highest(
          keymap.of([
            { key: "ArrowDown", run: () => move(1) },
            { key: "ArrowUp", run: () => move(-1) },
            { key: "Enter", run: accept },
            { key: "Tab", run: accept },
            {
              key: "Escape",
              run: () => {
                if (!current) return false
                show(null)
                return true
              },
            },
          ]),
        ),
        EditorView.updateListener.of((u) => {
          if (!u.view.hasFocus) {
            if (u.focusChanged && current?.view === u.view) show(null)
            return
          }
          if (!u.docChanged && !u.selectionSet) return
          const { head, empty } = u.state.selection.main
          const prefix = u.state.sliceDoc(
            Math.max(u.state.doc.lineAt(head).from, head - 256),
            head,
          )
          const query = empty && u.docChanged ? mentionQuery(prefix) : undefined
          if (
            query === undefined ||
            (!current && query !== "") ||
            !u.transactions.some(
              (t) => t.isUserEvent("input.type") || t.isUserEvent("delete"),
            )
          ) {
            if (current) show(null)
            return
          }
          const from = head - query.length - 1
          const needle = query.trim().toLowerCase()
          const matches = people.filter(
            (p) =>
              p.name.toLowerCase().includes(needle) ||
              p.email.toLowerCase().includes(needle),
          )
          show({ view: u.view, from, query, matches, index: 0 })
        }),
      ]
    : []
  return { extension, pick, show }
}
export function useMentions(people?: Person[]) {
  const [target, set] = React.useState<Target | null>(null)
  const selected = React.useRef<HTMLButtonElement>(null)
  const { extension, pick, show } = React.useMemo(
    () => createPicker(people, set),
    [people],
  )
  React.useLayoutEffect(() => {
    selected.current?.scrollIntoView({ block: "nearest" })
  }, [target])
  return {
    extension,
    menu: target && (
      <Popover
        open
        onOpenChange={(open) => {
          if (!open) show(null)
        }}
      >
        <PopoverContent
          initialFocus={false}
          finalFocus={false}
          anchor={{
            getBoundingClientRect: () => {
              const coords = target.view.coordsAtPos(target.from)
              return coords
                ? new DOMRect(
                    coords.left,
                    coords.top,
                    1,
                    coords.bottom - coords.top,
                  )
                : new DOMRect()
            },
          }}
          align="start"
          className="gap-0 p-1"
        >
          <div
            role="listbox"
            aria-label="Mention someone"
            className="max-h-64 overflow-y-auto"
          >
            {!target.matches.length && (
              <div className="p-3 text-center text-muted-foreground">
                No matching people
              </div>
            )}
            {target.matches.map((p, i) => (
              <Button
                key={p.id}
                type="button"
                ref={i === target.index ? selected : undefined}
                variant="ghost"
                tabIndex={-1}
                role="option"
                aria-selected={target.index === i}
                className="h-auto w-full justify-start py-2 text-start aria-selected:bg-accent"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(p)}
              >
                <span className="grid min-w-0">
                  <span className="truncate">{p.name}</span>
                  <span className="truncate text-xs font-normal text-muted-foreground">
                    {p.email}
                  </span>
                </span>
              </Button>
            ))}
          </div>
        </PopoverContent>
      </Popover>
    ),
  }
}
