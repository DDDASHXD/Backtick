import assert from "node:assert/strict"
import { test } from "node:test"

import {
  history,
  isolateHistory,
  redo,
  undo,
  undoDepth,
} from "@codemirror/commands"
import { ensureSyntaxTree, syntaxTree } from "@codemirror/language"
import { EditorView, WidgetType } from "@codemirror/view"
import { Compartment, EditorState, Transaction } from "@codemirror/state"

import {
  beginImageDrop,
  finishImageDrop,
  imageDropPositions,
} from "../lib/editor-image-drop"
import { linkedEditors } from "../lib/linked-editors"
import { findColorBlockRanges } from "../lib/markdown-color-blocks"
import { expandEmojiShortcodes } from "../lib/markdown-emoji"
import { richImageAttributes, richMarkdown } from "../lib/rich-markdown"
import RichEditPlugin, { fencedCodeLineDecorations } from "../lib/vendor/codemirror-rich-markdoc/rich-edit"

const peer = (initialState: EditorState) => ({
  state: initialState,
  update(transactions: readonly Transaction[]) {
    for (const transaction of transactions) {
      assert.equal(transaction.startState, this.state)
      this.state = transaction.state
    }
  },
})

test("both editor panes save the same Markdown through a single undo history", () => {
  const saved: string[] = []
  const linked = linkedEditors((markdown) => saved.push(markdown))
  const source = peer(
    EditorState.create({ doc: "# Note\n\n- [ ] Task", extensions: history() }),
  )
  const rich = peer(
    EditorState.create({ doc: source.state.doc, extensions: richMarkdown({}) }),
  )
  linked.attach(source, rich)

  linked.dispatch("source", [source.state.update({ selection: { anchor: 2 } })])
  linked.dispatch("rich", [rich.state.update({ selection: { anchor: 10 } })])
  assert.deepEqual(saved, [])
  assert.equal(source.state.selection.main.head, 2)

  linked.dispatch("rich", [
    rich.state.update({
      changes: { from: 11, to: 12, insert: "x" },
      annotations: isolateHistory.of("full"),
    }),
  ])
  assert.equal(source.state.doc.toString(), "# Note\n\n- [x] Task")
  assert.equal(rich.state.doc.toString(), source.state.doc.toString())
  assert.equal(undoDepth(source.state), 1)
  assert.equal(undoDepth(rich.state), 0)
  assert.equal(saved.length, 1)

  linked.dispatch("source", [
    source.state.update({ changes: { from: 6, insert: "!" } }),
  ])
  assert.equal(rich.state.doc.toString(), "# Note!\n\n- [x] Task")
  assert.equal(saved.length, 2)
  assert.ok(linked.history(undo, "rich"))
  assert.equal(rich.state.doc.toString(), "# Note\n\n- [x] Task")
  assert.ok(linked.history(undo, "rich"))
  assert.equal(rich.state.selection.main.head, 10)
  assert.equal(source.state.doc.toString(), "# Note\n\n- [ ] Task")
  assert.ok(linked.history(redo, "source"))
  assert.equal(rich.state.doc.toString(), "# Note\n\n- [x] Task")
  assert.equal(saved.length, 5)
})

test("switching selection and reconfiguring rich Preview neither changes the document nor saves", () => {
  const edits: string[] = []
  const linked = linkedEditors((markdown) => edits.push(markdown))
  const settings = new Compartment()
  const source = peer(
    EditorState.create({ doc: "**bold**\n\n> Quote", extensions: history() }),
  )
  const rich = peer(
    EditorState.create({
      doc: source.state.doc,
      extensions: settings.of(richMarkdown({})),
    }),
  )
  linked.attach(source, rich)

  linked.dispatch("rich", [
    rich.state.update({
      changes: { from: 2, to: 6, insert: "strong" },
      selection: { anchor: 8 },
      userEvent: "input.type",
    }),
  ])
  linked.dispatch("rich", [
    rich.state.update({
      effects: settings.reconfigure(richMarkdown({ assetQuery: "note=one" })),
    }),
  ])
  linked.dispatch("source", [
    source.state.update({
      selection: rich.state.selection,
      annotations: Transaction.addToHistory.of(false),
    }),
  ])
  assert.equal(source.state.doc.toString(), "**strong**\n\n> Quote")
  assert.equal(source.state.selection.main.head, 8)
  assert.equal(undoDepth(source.state), 1)
  assert.deepEqual(edits, ["**strong**\n\n> Quote"])
})

test("an image drop in Preview stays anchored through source edits and undoes once", () => {
  const edits: string[] = []
  const linked = linkedEditors((markdown) => edits.push(markdown))
  const source = peer(
    EditorState.create({
      doc: "first\nsecond",
      extensions: [history(), imageDropPositions],
    }),
  )
  const rich = peer(
    EditorState.create({
      doc: source.state.doc,
      extensions: imageDropPositions,
    }),
  )
  linked.attach(source, rich)

  const drop = Symbol()
  linked.dispatch("rich", [rich.state.update(beginImageDrop(drop, 6))])
  linked.dispatch("source", [
    source.state.update({ changes: { from: 0, insert: "typed " } }),
  ])
  const img = "/api/uploads/aaaaaaaaaaaaaaaaaaaaaaaa"
  linked.dispatch("rich", [
    rich.state.update(finishImageDrop(rich.state, drop, [img])),
  ])
  assert.equal(
    source.state.doc.toString(),
    `typed first\n![image](${img})second`,
  )
  assert.equal(edits.length, 2)
  assert.ok(linked.history(undo, "source"))
  assert.equal(rich.state.doc.toString(), "typed first\nsecond")
})

test("rich parsing supports YAML, GFM, code and images without rewriting Markdown", () => {
  const markdown = [
    "---",
    "title: Test",
    "---",
    "#   Heading",
    "",
    "- [ ] Task",
    "  - [x] Nested",
    "",
    "| A | B |",
    "| - | - |",
    "| x | y |",
    "",
    "```js",
    "const n = 1",
    "```",
    "",
    "![alt](/api/uploads/aaaaaaaaaaaaaaaaaaaaaaaa)",
    "",
    "~~struck~~ and [brackets]",
  ].join("\r\n")
  const state = EditorState.create({
    doc: markdown,
    extensions: richMarkdown({}),
  })
  const tree = ensureSyntaxTree(state, state.doc.length, 1000)
  assert.ok(tree)
  const names: string[] = []
  tree.iterate({
    enter: ({ name }) => {
      names.push(name)
    },
  })
  for (const node of [
    "Frontmatter",
    "ATXHeading1",
    "TaskMarker",
    "Table",
    "FencedCode",
    "Image",
    "Strikethrough",
  ])
    assert.ok(names.includes(node), `expected ${node}`)
  assert.equal(names.filter((name) => name === "TaskMarker").length, 2)
  assert.equal(state.doc.toString(), markdown.replaceAll("\r\n", "\n"))
})

test("fenced code line decorations include blank lines inside the fence", () => {
  const markdown = [
    "```js",
    'const hello = "world";',
    "",
    "(async () => {",
    '  console.log("hello, ", hello);',
    "})",
    "```",
  ].join("\n")
  const state = EditorState.create({
    doc: markdown,
    extensions: richMarkdown({}),
  })
  const tree = ensureSyntaxTree(state, state.doc.length, 1000)
  assert.ok(tree)
  let fence: { from: number; to: number } | undefined
  syntaxTree(state).iterate({
    enter(node) {
      if (node.name === "FencedCode") fence = { from: node.from, to: node.to }
    },
  })
  assert.ok(fence)
  const lines = fencedCodeLineDecorations(state, fence.from, fence.to)
  assert.equal(lines.length, state.doc.lines)
  assert.ok(
    lines.some((line) => line.from === state.doc.line(3).from),
    "blank line inside the fence should keep the code background",
  )
})

test("color block ranges and emoji shortcodes match HackMD syntax", () => {
  const source = [
    ":::warning",
    ":warning: Warnings",
    ":::",
    "",
    "```",
    ":::info",
    "code",
    ":::",
    "```",
    "",
    "Hi :100:",
  ].join("\n")
  assert.deepEqual(findColorBlockRanges(source), [
    {
      from: 0,
      to: ":::warning\n:warning: Warnings\n:::".length,
      type: "warning",
      inner: ":warning: Warnings",
    },
  ])
  assert.equal(expandEmojiShortcodes("Hi :100: :nope:"), "Hi 💯 :nope:")
})

test("rich images keep note/share context out of the stored URL", () => {
  const path = "/api/uploads/aaaaaaaaaaaaaaaaaaaaaaaa"
  assert.deepEqual(
    richImageAttributes(
      { src: `https://backtick.test${path}`, alt: "Test" },
      {
        uploadOrigin: "https://backtick.test",
        assetQuery: "share=test",
      },
    ),
    { src: `${path}?share=test`, alt: "Test", title: "" },
  )
  assert.equal(
    richImageAttributes({ src: path }, { assetQuery: "note=123" })?.src,
    `${path}?note=123`,
  )
  assert.equal(
    richImageAttributes({ src: "https://example.test/a.png" }, {})?.src,
    "https://example.test/a.png",
  )
  assert.equal(
    richImageAttributes({ src: "data:image/png;base64,abc" }, {}),
    undefined,
  )
})

test("rich cards use individual top-level bullets alongside normal tasks", () => {
  const seen: string[] = []
  const doc = "Start\n\n- [{} ] First\n- [ ] Normal\n- [{}x] Second\n\n> [{} ] Old"
  EditorState.create({
    doc,
    extensions: richMarkdown({
      listItemWidget(source) {
        seen.push(source)
        return null
      },
    }),
  })
  assert.deepEqual(seen, ["- [{} ] First", "- [ ] Normal", "- [{}x] Second"])
})

test("editing a card keeps the email array visible outside the cursor", () => {
  const card = '- [{"people":["ada@example.org"],"remind":"2026-12-14T12:17:00.000Z"} ] Test'
  const doc = card + "\n\n[Site](https://example.org)"
  const state = EditorState.create({
    doc,
    selection: { anchor: card.length },
    extensions: richMarkdown({}),
  })
  const plugin = new RichEditPlugin({
    state,
    visibleRanges: [{ from: 0, to: doc.length }],
  })
  const hidden: string[] = []
  plugin.decorations.between(0, doc.length, (from, to, decoration) => {
    if (decoration.spec.class === "cm-markdoc-hidden")
      hidden.push(state.sliceDoc(from, to))
  })
  assert.ok(hidden.includes("https://example.org"))
  assert.ok(!hidden.includes("ada@example.org"))
  assert.ok(plugin.decorations.iter().from >= card.length)
})


test("a parked preview cursor does not hide the first reminder card", () => {
  class Card extends WidgetType {
    toDOM(): HTMLElement { throw Error("No DOM in this test") }
  }
  let state = EditorState.create({
    doc: "- [{} ] Hello world",
    extensions: richMarkdown({ listItemWidget: () => new Card() }),
  })
  const hasCard = () => state.facet(EditorView.decorations).some(set =>
    typeof set !== "function" && set.iter().value?.spec.widget instanceof Card
  )
  const focus = (focused: boolean) => {
    const effects = state.facet(EditorView.focusChangeEffect)
      .flatMap(fn => fn(state, focused) ?? [])
    state = state.update({ effects }).state
  }
  assert.ok(hasCard())
  focus(true)
  assert.equal(hasCard(), false)
  focus(false)
  assert.ok(hasCard())
})

test("links are clickable at their boundaries and editable inside, with code and images excluded", () => {
  const doc = "[Site](https://example.org) [[Research]] `[[Code]]` ![image](https://img.example.org) [bad](javascript:alert)"
  function links(anchor: number) {
    const state = EditorState.create({ doc, selection: { anchor }, extensions: richMarkdown({}) })
    const plugin = new RichEditPlugin({state, visibleRanges: [{from: 0, to: doc.length}]})
    const labels: string[] = []
    plugin.decorations.between(0,doc.length,(from,to,deco)=>{
      if(deco.spec.tagName==="a")labels.push(state.sliceDoc(from,to))
    })
    return labels
  }
  assert.deepEqual(links(0), ["Site", "Research"])
  assert.deepEqual(links(doc.indexOf(" [[")), ["Site", "Research"])
  assert.deepEqual(links(2), ["Research"])
  assert.deepEqual(links(doc.indexOf("Research")), ["Site"])
})

test("rich tables keep internal links, trailing text and adjacent cells", () => {
  const target = "Spotify wrapped|0123456789abcdef01234567"
  const doc = [
    "",
    "| Tid | Opgave | Status |",
    "| --- | --- | --- |",
    `| 19.10 | [[${target}]] eller [[Gæt en fordom]]. | Klar |`,
    "| 20.00 | `[[Code]]` | Slut |",
  ].join("\n")
  const state = EditorState.create({ doc, extensions: richMarkdown({}) })
  const elements: TestElement[] = []
  const ownerDocument = {
    createElement(tag: string) {
      const element = new TestElement(tag)
      elements.push(element)
      return element
    },
  }
  class TestElement {
    ownerDocument = ownerDocument
    dataset: Record<string, string> = {}
    children: (string | TestElement)[] = []
    constructor(readonly tag: string) {}
    append(child: string | TestElement) {
      this.children.push(child)
    }
    closest(selector: string) {
      return selector.split(", ").includes(this.tag) ? this : null
    }
    get textContent(): string {
      return this.children
        .map((c) => (typeof c === "string" ? c : c.textContent))
        .join("")
    }
    set textContent(value: string) {
      this.children = [value]
    }
  }
  for (const set of state.facet(EditorView.decorations)) {
    if (typeof set === "function") continue
    const widget = set.iter().value?.spec.widget
    if (widget) widget.toDOM({ dom: { ownerDocument } })
  }
  assert.deepEqual(
    elements.filter((e) => e.tag === "td").map((e) => e.textContent),
    [
      "19.10",
      "Spotify wrapped eller Gæt en fordom.",
      "Klar",
      "20.00",
      "[[Code]]",
      "Slut",
    ],
  )
  assert.deepEqual(
    elements.filter((e) => e.tag === "a").map((e) => e.dataset.wiki),
    [target, "Gæt en fordom"],
  )
  assert.equal(state.doc.toString(), doc)
})
