import { syntaxTree } from "@codemirror/language"
import type { EditorState, Range } from "@codemirror/state"
import { Decoration, EditorView, keymap } from "@codemirror/view"
import { linkAddress, wikiPattern, wikiTarget } from "./note-links"

function inCodeOrLink(
  node: ReturnType<ReturnType<typeof syntaxTree>["resolveInner"]>,
): boolean {
  return (
    [
      "InlineCode",
      "FencedCode",
      "CodeBlock",
      "HTMLBlock",
      "Image",
      "Link",
      "URL",
      "Autolink",
    ].includes(node.name) ||
    (!!node.parent && inCodeOrLink(node.parent))
  )
}
const hidden = Decoration.mark({ class: "cm-markdoc-hidden" })
export function decorateLinks(
  state: EditorState,
  from: number,
  to: number,
  widgets: Range<Decoration>[],
) {
  const tree = syntaxTree(state)
  const inside = (a: number, b: number) =>
    state.selection.ranges.some((r) => r.to > a && r.from < b)
  function mark(
    a: number,
    b: number,
    start: number,
    end: number,
    attributes: Record<string, string>,
    url?: { from: number; to: number },
  ) {
    if (end <= start || inside(a, b)) return
    if (start > a) widgets.push(hidden.range(a, start))
    widgets.push(
      Decoration.mark({
        tagName: "a",
        class: "cm-markdoc-link cursor-pointer",
        attributes: {
          ...attributes,
          "data-end": String(b),
          contenteditable: "false",
        },
      }).range(start, end),
    )
    if (url && url.from >= end && url.to > url.from) {
      if (end < url.from) widgets.push(hidden.range(end, url.from))
      widgets.push(hidden.range(url.from, url.to))
      if (url.to < b) widgets.push(hidden.range(url.to, b))
    } else if (end < b) widgets.push(hidden.range(end, b))
  }
  tree.iterate({
    from,
    to,
    enter(node) {
      if (
        node.name === "ListItem" &&
        state.sliceDoc(node.from, node.from + 4) === "- [{"
      )
        return false
      if (
        [
          "Image",
          "InlineCode",
          "FencedCode",
          "CodeBlock",
          "HTMLBlock",
        ].includes(node.name)
      )
        return false
      if (!["Link", "Autolink", "URL"].includes(node.name)) return
      const url = node.name === "URL" ? node.node : node.node.getChild("URL")
      if (!url) return false
      const href = linkAddress(state.sliceDoc(url.from, url.to))
      const labelEnd = node.node.getChildren("LinkMark")[1]?.from
      if (href)
        mark(
          node.from,
          node.to,
          node.name === "Link" ? node.from + 1 : url.from,
          node.name === "Link" ? (labelEnd ?? node.to) : url.to,
          {
            href,
            rel: "noreferrer noopener",
            target: href.startsWith("#") ? "_self" : "_blank",
          },
          url,
        )
      return false
    },
  })
  for (const match of state.sliceDoc(from, to).matchAll(wikiPattern)) {
    const a = from + match.index,
      b = a + match[0].length
    const node = tree.resolveInner(a, 1)
    if (node.getChild("URL") || node.type.isError || inCodeOrLink(node))
      continue
    const target = wikiTarget(match[1])
    if (target.title)
      mark(a, b, a + 2, b - 2 - (target.id ? 25 : 0), {
        href: "#",
        "data-wiki": match[1],
      })
  }
}

function anchor(target: EventTarget | null) {
  return target instanceof Element
    ? target.closest<HTMLAnchorElement>("a.cm-markdoc-link")
    : null
}
export function richLinks(open: (target: string) => void) {
  return [
    EditorView.domEventHandlers({
      mousedown(event) {
        if (!anchor(event.target)) return false
        event.preventDefault()
        return true
      },
      click(event) {
        const link = anchor(event.target)
        if (!link) return false
        const wiki = link.dataset.wiki
        if (!wiki) return false
        event.preventDefault()
        open(wiki)
        return true
      },
    }),
    keymap.of([
      {
        key: "Backspace",
        run(view) {
          const { head, empty } = view.state.selection.main
          if (
            !empty ||
            !head ||
            view.state.selection.ranges.length !== 1 ||
            !view.dom.querySelector(
              'a.cm-markdoc-link[data-end="' + head + '"]',
            )
          )
            return false
          view.dispatch({ selection: { anchor: head - 1 } })
          return true
        },
      },
    ]),
  ]
}
