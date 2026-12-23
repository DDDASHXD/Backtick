import { linkAddress, wikiPattern, wikiTarget } from "./note-links"
import { parseRecipe } from "@/lib/markdown-recipe"
import { isolateHistory } from "@codemirror/commands"
import { markdown } from "@codemirror/lang-markdown"
import { yamlFrontmatter } from "@codemirror/lang-yaml"
import { languages } from "@codemirror/language-data"
import { syntaxTree } from "@codemirror/language"
import {
  RangeSet,
  StateField,
  type EditorState,
  type Range,
} from "@codemirror/state"
import {
  Decoration,
  EditorView,
  ViewPlugin,
  WidgetType,
  type DecorationSet,
  type ViewUpdate,
} from "@codemirror/view"
import { GFM } from "@lezer/markdown"
import Markdoc, { type RenderableTreeNode } from "@markdoc/markdoc"
import { defaultUrlTransform } from "react-markdown"

import {
  parseAlertBlockquote,
  type AlertType,
} from "@/lib/markdown-alerts"
import {
  findColorBlockRanges,
  type ColorBlockType,
} from "@/lib/markdown-color-blocks"
import {
  EMOJI_SHORTCODE,
  emojiFromShortcode,
  expandEmojiShortcodes,
} from "@/lib/markdown-emoji"
import { findInlineMarkupRanges } from "@/lib/markdown-inline"
import { parseTimeBlockquote } from "@/lib/markdown-time"
import {
  findPairedBlockHtmlRanges,
  findPairedInlineHtmlRanges,
  NOTE_MD_SURFACE,
  sanitizeHtmlFragment,
  splitHtmlMarkdownContainer,
} from "@/lib/markdown-html"
import {
  findTocHeadingRanges,
  findTocMarkerRanges,
} from "@/lib/markdown-toc"
import { renderMarkdownHtml } from "@/lib/render-markdown-html"
import { withReaderAssetQuery } from "@/lib/reader-assets"
import richMarkdoc from "@/lib/vendor/codemirror-rich-markdoc/index"
import { touchesSelection } from "@/lib/vendor/codemirror-rich-markdoc/render-block"

const language = yamlFrontmatter({
  content: markdown({ codeLanguages: languages, extensions: GFM }),
})

type AssetOptions = {
  tableWidget?: (
    state: EditorState,
    from: number,
    renderCell: (raw: string, parent: HTMLElement) => void,
  ) => WidgetType | null
  listItemWidget?: (source: string, from: number) => WidgetType | null
  assetQuery?: string
  uploadOrigin?: string
}
type ImageAttributes = { src: string; alt: string; title: string }

export const richImageAttributes = (
  attributes: Record<string, unknown>,
  { assetQuery, uploadOrigin }: AssetOptions,
): ImageAttributes | undefined => {
  const source =
    typeof attributes.src === "string" &&
    defaultUrlTransform(attributes.src.trim())
  if (!source) return
  try {
    if (
      !["http:", "https:"].includes(
        new URL(source, "https://relative.invalid").protocol,
      )
    )
      return
  } catch {
    return
  }

  return {
    src: withReaderAssetQuery(source, assetQuery, uploadOrigin),
    alt: typeof attributes.alt === "string" ? attributes.alt : "",
    title: typeof attributes.title === "string" ? attributes.title : "",
  }
}

const createImage = (
  document: Document,
  { src, alt, title }: ImageAttributes,
) => {
  const image = document.createElement("img")
  image.className = "cm-markdoc-image"
  image.src = src
  image.alt = alt
  if (title) image.title = title
  image.decoding = "async"
  image.draggable = false
  return image
}

const safeBlockTags = new Set([
  "p",
  "blockquote",
  "table",
  "thead",
  "tbody",
  "tr",
  "th",
  "td",
  "strong",
  "em",
  "s",
  "del",
  "mark",
  "sup",
  "sub",
  "code",
  "pre",
  "ul",
  "ol",
  "li",
  "hr",
  "br",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "aside",
  "time",
  "kbd",
  "u",
  "div",
  "span",
  "details",
  "summary",
  "figure",
  "figcaption",
  "section",
])

function appendBlockText(parent: HTMLElement, text: string) {
  let start = 0
  if (text.includes("[[") && parent.closest("td, th") && !parent.closest("code, pre, a")) {
    for (const match of text.matchAll(wikiPattern)) {
      const { title } = wikiTarget(match[1])
      if (!title) continue
      parent.append(expandEmojiShortcodes(text.slice(start, match.index)))
      const link = parent.ownerDocument.createElement("a")
      link.className = "cm-markdoc-link cursor-pointer"
      link.href = "#"
      link.dataset.wiki = match[1]
      link.textContent = title
      parent.append(link)
      start = match.index + match[0].length
    }
  }
  parent.append(expandEmojiShortcodes(text.slice(start)))
}

// Render only the Markdown elements we support; never insert generated HTML
// or forward arbitrary attributes from a note.
export const renderRichBlock = (
  node: RenderableTreeNode,
  parent: HTMLElement,
  options: AssetOptions,
) => {
  if (!Markdoc.Tag.isTag(node)) {
    if (typeof node === "string" || typeof node === "number")
      appendBlockText(parent, String(node))
    return
  }
  const document = parent.ownerDocument
  if (node.name === "img") {
    const image = richImageAttributes(node.attributes, options)
    if (image) parent.append(createImage(document, image))
    else if (typeof node.attributes.alt === "string")
      parent.append(node.attributes.alt)
    return
  }
  const href=node.name==="a" && typeof node.attributes.href==="string"?linkAddress(node.attributes.href):null
  const tag = node.name === "a" && !href ? "span" : node.name
  const element =
    safeBlockTags.has(tag) || tag === "span" || !!href
      ? document.createElement(tag)
      : parent
  if (node.name === "a") element.className = "cm-markdoc-link"
  if(href)Object.assign(element,{href,target:"_blank",rel:"noreferrer noopener"})
  if (element !== parent) parent.append(element)
  for (const child of node.children) renderRichBlock(child, element, options)
}

class ImageWidget extends WidgetType {
  constructor(private readonly image: ImageAttributes) {
    super()
  }

  eq(other: ImageWidget) {
    return (
      this.image.src === other.image.src &&
      this.image.alt === other.image.alt &&
      this.image.title === other.image.title
    )
  }

  toDOM(view: EditorView) {
    return createImage(view.dom.ownerDocument, this.image)
  }

  ignoreEvent() {
    return false
  }
}

class EmojiWidget extends WidgetType {
  constructor(private readonly emoji: string) {
    super()
  }

  eq(other: EmojiWidget) {
    return this.emoji === other.emoji
  }

  toDOM(view: EditorView) {
    const span = view.dom.ownerDocument.createElement("span")
    span.className = "cm-markdoc-emoji"
    span.textContent = this.emoji
    return span
  }

  ignoreEvent() {
    return false
  }
}

class HtmlWidget extends WidgetType {
  constructor(
    private readonly html: string,
    private readonly block: boolean,
    private readonly options: AssetOptions = {},
    private readonly markdownContainer = false,
  ) {
    super()
  }

  eq(other: HtmlWidget) {
    return (
      this.html === other.html &&
      this.block === other.block &&
      this.markdownContainer === other.markdownContainer &&
      this.options.assetQuery === other.options.assetQuery &&
      this.options.uploadOrigin === other.options.uploadOrigin
    )
  }

  toDOM(view: EditorView) {
    const document = view.dom.ownerDocument
    const wrap = document.createElement(this.block ? "div" : "span")
    wrap.className = this.block
      ? `cm-markdoc-html ${NOTE_MD_SURFACE}`
      : "cm-markdoc-html-inline"

    let safe = ""
    if (this.markdownContainer) {
      const parts = splitHtmlMarkdownContainer(this.html)
      if (parts) {
        const inner = renderMarkdownHtml(parts.inner, this.options)
        safe = sanitizeHtmlFragment(`${parts.open}${inner}${parts.close}`)
      }
    }
    if (!safe) safe = sanitizeHtmlFragment(this.html)

    if (safe) wrap.innerHTML = safe
    else if (/^<\/[A-Za-z][\w:-]*\s*>\s*$/.test(this.html.trim())) {
      // Orphan closing tags sanitize to empty — do not show them as text.
      wrap.style.display = "none"
    } else wrap.textContent = this.html
    return wrap
  }

  ignoreEvent() {
    return false
  }
}

// CodeMirror measures the widget's border box. Keep child margins inside
// that box so clicks below a rendered block map to the right line.
function wrapRenderedBlock(block: HTMLElement) {
  const wrapper = block.ownerDocument.createElement("div")
  wrapper.style.display = "flow-root"
  wrapper.appendChild(block)
  return wrapper
}

class ColorBlockWidget extends WidgetType {
  constructor(
    private readonly type: ColorBlockType,
    private readonly inner: string,
    private readonly options: AssetOptions,
  ) {
    super()
  }

  eq(other: ColorBlockWidget) {
    return (
      this.type === other.type &&
      this.inner === other.inner &&
      this.options === other.options
    )
  }

  toDOM(view: EditorView) {
    const aside = view.dom.ownerDocument.createElement("aside")
    aside.className = `cm-markdoc-renderBlock md-color-block md-color-block-${this.type}`
    try {
      const source = expandEmojiShortcodes(this.inner)
      renderRichBlock(
        Markdoc.transform(Markdoc.parse(source || "\n")),
        aside,
        this.options,
      )
      if (!aside.textContent?.trim() && !aside.querySelector("img, hr")) {
        aside.textContent = this.inner
      }
    } catch {
      aside.textContent = this.inner
    }
    return wrapRenderedBlock(aside)
  }

  ignoreEvent() {
    return false
  }
}

class AlertWidget extends WidgetType {
  constructor(
    private readonly type: AlertType,
    private readonly inner: string,
    private readonly options: AssetOptions,
  ) {
    super()
  }

  eq(other: AlertWidget) {
    return (
      this.type === other.type &&
      this.inner === other.inner &&
      this.options === other.options
    )
  }

  toDOM(view: EditorView) {
    const aside = view.dom.ownerDocument.createElement("aside")
    aside.className = `cm-markdoc-renderBlock md-alert md-alert-${this.type}`
    aside.dataset.alert = this.type
    if (!this.inner.trim()) return wrapRenderedBlock(aside)
    try {
      const source = expandEmojiShortcodes(this.inner)
      renderRichBlock(
        Markdoc.transform(Markdoc.parse(source || "\n")),
        aside,
        this.options,
      )
      if (!aside.textContent?.trim() && !aside.querySelector("img, hr")) {
        aside.textContent = this.inner
      }
    } catch {
      aside.textContent = this.inner
    }
    return wrapRenderedBlock(aside)
  }

  ignoreEvent() {
    return false
  }
}

class TimeQuoteWidget extends WidgetType {
  constructor(private readonly stamp: string) {
    super()
  }

  eq(other: TimeQuoteWidget) {
    return this.stamp === other.stamp
  }

  toDOM(view: EditorView) {
    const quote = view.dom.ownerDocument.createElement("blockquote")
    quote.className = "cm-markdoc-renderBlock md-time"
    const time = view.dom.ownerDocument.createElement("time")
    time.className = "md-time-stamp"
    time.textContent = this.stamp
    quote.append(time)
    return wrapRenderedBlock(quote)
  }

  ignoreEvent() {
    return false
  }
}

class TocWidget extends WidgetType {
  constructor(
    private readonly headings: { from: number; label: string; level: number }[],
  ) {
    super()
  }

  eq(other: TocWidget) {
    return (
      this.headings.length === other.headings.length &&
      this.headings.every(
        (heading, index) =>
          heading.from === other.headings[index]?.from &&
          heading.label === other.headings[index]?.label &&
          heading.level === other.headings[index]?.level,
      )
    )
  }

  toDOM(view: EditorView) {
    const nav = view.dom.ownerDocument.createElement("nav")
    nav.className = "cm-markdoc-renderBlock md-toc"
    nav.setAttribute("aria-label", "Table of contents")
    if (!this.headings.length) {
      const empty = view.dom.ownerDocument.createElement("p")
      empty.className = "md-toc-empty"
      empty.textContent = "No headings yet"
      nav.append(empty)
      return wrapRenderedBlock(nav)
    }
    const list = view.dom.ownerDocument.createElement("ul")
    list.className = "md-toc-list"
    const base = this.headings.reduce(
      (minimum, { level }) => Math.min(minimum, level),
      6,
    )
    for (const heading of this.headings) {
      const item = view.dom.ownerDocument.createElement("li")
      item.className = "md-toc-item"
      item.style.paddingInlineStart = `${(heading.level - base) * 0.75}rem`
      const link = view.dom.ownerDocument.createElement("a")
      link.className = "md-toc-link"
      link.href = "#"
      link.textContent = heading.label
      link.addEventListener("mousedown", (event) => {
        event.preventDefault()
        view.dispatch({
          selection: { anchor: heading.from },
          effects: EditorView.scrollIntoView(heading.from, { y: "center" }),
        })
        view.focus()
      })
      item.append(link)
      list.append(item)
    }
    nav.append(list)
    return wrapRenderedBlock(nav)
  }

  ignoreEvent() {
    return false
  }
}

const codeFenceNames = new Set([
  "FencedCode",
  "CodeBlock",
  "InlineCode",
  "CodeText",
  "Frontmatter",
  "Comment",
  "Image",
  "TaskMarker",
])

/** Skip emoji/inline markup inside these; HTML blocks place their own widgets. */
const markupSkipNames = new Set([
  ...codeFenceNames,
  "HTMLBlock",
  "HTMLTag",
])

const insideSkippedNode = (
  state: EditorState,
  pos: number,
  names: Set<string> = codeFenceNames,
) => {
  let node = syntaxTree(state).resolveInner(pos, 1) as {
    name: string
    parent: typeof node | null
  } | null
  while (node) {
    if (names.has(node.name)) return true
    node = node.parent
  }
  return false
}

class TaskWidget extends WidgetType {
  constructor(private readonly checked: boolean) {
    super()
  }

  eq(other: TaskWidget) {
    return this.checked === other.checked
  }

  toDOM(view: EditorView) {
    const input = view.dom.ownerDocument.createElement("input")
    input.type = "checkbox"
    input.checked = this.checked
    input.className = "cm-markdoc-task"
    input.setAttribute("aria-label", "Completed task")
    input.addEventListener("change", () => {
      const from = view.posAtDOM(input)
      const marker = view.state.sliceDoc(from, from + 3)
      if (!/^\[[ xX]\]$/.test(marker)) {
        input.checked = this.checked
        return
      }
      view.dispatch({
        changes: {
          from: from + 1,
          to: from + 2,
          insert: input.checked ? "x" : " ",
        },
        annotations: isolateHistory.of("full"),
      })
      if (!input.isConnected) view.focus()
    })
    return input
  }
}

class AmountWidget extends WidgetType {
  constructor(readonly text: string) {
    super()
  }
  eq(other: AmountWidget) {
    return this.text === other.text
  }
  toDOM(view: EditorView) {
    const span = view.dom.ownerDocument.createElement("span")
    span.className = "cm-recipe-amount"
    span.textContent = this.text
    return span
  }
  ignoreEvent() {
    return false
  }
}

class PortionsWidget extends WidgetType {
  constructor(readonly count: number) {
    super()
  }
  eq(other: PortionsWidget) {
    return this.count === other.count
  }
  toDOM(view: EditorView) {
    const doc = view.dom.ownerDocument
    const group = doc.createElement("span")
    group.className = "cm-recipe-portions"
    const button = (delta: number) => {
      const control = doc.createElement("button")
      control.type = "button"
      control.textContent = delta < 0 ? "−" : "+"
      control.setAttribute(
        "aria-label",
        delta < 0 ? "Decrease servings" : "Increase servings",
      )
      control.disabled =
        this.count + delta < 1 || !Number.isSafeInteger(this.count + delta)
      control.onclick = () => {
        const recipe = parseRecipe(view.state.doc.toString())
        if (!recipe || view.state.readOnly || recipe.portions !== this.count)
          return
        view.dispatch({
          changes: {
            from: recipe.from,
            to: recipe.to,
            insert: String(this.count + delta),
          },
          annotations: isolateHistory.of("full"),
        })
      }
      return control
    }
    const label = this.count + (this.count === 1 ? " serving" : " servings")
    if (view.state.readOnly) group.append(label)
    else group.append(button(-1), label, button(1))
    return group
  }
}

const recipes = new WeakMap<
  EditorState["doc"],
  ReturnType<typeof parseRecipe>
>()

function decorateRecipe(state: EditorState, widgets: Range<Decoration>[]) {
  const { doc } = state
  if (!/^\uFEFF?---[ \t]*$/.test(doc.line(1).text)) return
  if (!recipes.has(doc)) recipes.set(doc, parseRecipe(doc.toString()))
  const recipe = recipes.get(doc)
  if (!recipe) return
  widgets.push(
    Decoration.widget({
      widget: new PortionsWidget(recipe.portions),
      side: 1,
    }).range(recipe.heading),
  )
  for (const { from, to, text } of recipe.amounts) {
    if (
      touchesSelection(state, from, to) ||
      insideSkippedNode(state, from, markupSkipNames)
    )
      continue
    widgets.push(
      Decoration.replace({ widget: new AmountWidget(text) }).range(from, to),
    )
  }
}

const inlineWidgets = (options: AssetOptions) =>
  ViewPlugin.fromClass(
    class {
      decorations

      constructor(view: EditorView) {
        this.decorations = this.build(view)
      }

      update({
        view,
        docChanged,
        selectionSet,
        viewportChanged,
        startState,
        state,
      }: ViewUpdate) {
        if (
          docChanged ||
          selectionSet ||
          viewportChanged ||
          syntaxTree(startState) !== syntaxTree(state)
        )
          this.decorations = this.build(view)
      }

      build({ state, visibleRanges }: EditorView) {
        const widgets: Range<Decoration>[] = []
        decorateRecipe(state, widgets)
        const htmlInlineSkip = new Set([...codeFenceNames, "HTMLBlock"])
        for (const { from, to } of visibleRanges) {
          const htmlTags: { from: number; to: number; text: string }[] = []
          syntaxTree(state).iterate({
            from,
            to,
            enter(node) {
              // HTMLBlock uses a StateField — plugins cannot emit block decorations.
              if (node.name === "HTMLTag") {
                if (insideSkippedNode(state, node.from, htmlInlineSkip))
                  return false
                htmlTags.push({
                  from: node.from,
                  to: node.to,
                  text: state.sliceDoc(node.from, node.to),
                })
                return false
              }
              if (node.name !== "Image" && node.name !== "TaskMarker") return
              if (touchesSelection(state, node.from, node.to)) return false
              const source = state.sliceDoc(node.from, node.to)
              let widget: WidgetType | undefined
              if (node.name === "TaskMarker") {
                widget = new TaskWidget(/x/i.test(source))
              } else if (node.node.getChild("URL")) {
                const paragraph = Markdoc.parse(source).children[0]
                const imageNode = paragraph?.children[0]?.children[0]
                if (imageNode?.type === "image") {
                  const { src, alt, title } = imageNode.attributes
                  const image = richImageAttributes(
                    { src, alt, title },
                    options,
                  )
                  if (image) widget = new ImageWidget(image)
                }
              }
              if (widget)
                widgets.push(
                  Decoration.replace({ widget }).range(node.from, node.to),
                )
              return false
            },
          })

          for (const range of findPairedInlineHtmlRanges(htmlTags)) {
            if (touchesSelection(state, range.from, range.to)) continue
            widgets.push(
              Decoration.replace({
                widget: new HtmlWidget(
                  state.sliceDoc(range.from, range.to),
                  false,
                  options,
                ),
              }).range(range.from, range.to),
            )
          }

          const text = state.sliceDoc(from, to)
          const pattern = new RegExp(EMOJI_SHORTCODE.source, "gi")
          for (const match of text.matchAll(pattern)) {
            const name = match[1]
            if (!name || match.index === undefined) continue
            const emoji = emojiFromShortcode(name)
            if (!emoji) continue
            const start = from + match.index
            const end = start + match[0].length
            if (touchesSelection(state, start, end)) continue
            if (insideSkippedNode(state, start, markupSkipNames)) continue
            widgets.push(
              Decoration.replace({
                widget: new EmojiWidget(emoji),
              }).range(start, end),
            )
          }

          for (const mark of findInlineMarkupRanges(text, 0, text.length)) {
            const start = from + mark.from
            const end = from + mark.to
            if (touchesSelection(state, start, end)) continue
            if (insideSkippedNode(state, start, markupSkipNames)) continue
            const className =
              mark.kind === "mark"
                ? "cm-md-highlight"
                : mark.kind === "sup"
                  ? "cm-md-sup"
                  : "cm-md-sub"
            widgets.push(
              Decoration.mark({ class: className }).range(
                from + mark.innerFrom,
                from + mark.innerTo,
              ),
            )
            // Hide delimiter tokens the same way bold/italic marks disappear.
            if (mark.innerFrom > mark.from) {
              widgets.push(
                Decoration.mark({ class: "cm-markdoc-hidden" }).range(
                  start,
                  from + mark.innerFrom,
                ),
              )
            }
            if (mark.innerTo < mark.to) {
              widgets.push(
                Decoration.mark({ class: "cm-markdoc-hidden" }).range(
                  from + mark.innerTo,
                  end,
                ),
              )
            }
          }
        }
        return Decoration.set(widgets, true)
      }
    },
    { decorations: (plugin) => plugin.decorations },
  )

const replaceHackmdBlocks = (state: EditorState, options: AssetOptions) => {
  const decorations: Range<Decoration>[] = []
  const source = state.doc.toString()
  const occupied: { from: number; to: number }[] = []
  const take = (from: number, to: number) => {
    if (from >= to) return false
    if (insideSkippedNode(state, from)) return false
    if (touchesSelection(state, from, to)) return false
    if (occupied.some((range) => from < range.to && to > range.from))
      return false
    occupied.push({ from, to })
    return true
  }

  for (const block of findColorBlockRanges(source)) {
    if (!take(block.from, block.to)) continue
    decorations.push(
      Decoration.replace({
        widget: new ColorBlockWidget(block.type, block.inner, options),
        block: true,
      }).range(block.from, block.to),
    )
  }

  // CommonMark ends type-6 HTML blocks at blank lines, so containers that
  // wrap Markdown become open-tag / close-tag HTMLBlocks. Pair those first.
  const htmlBlocks: { from: number; to: number; text: string }[] = []
  syntaxTree(state).iterate({
    enter(node) {
      if (node.name !== "HTMLBlock") return
      htmlBlocks.push({
        from: node.from,
        to: node.to,
        text: state.sliceDoc(node.from, node.to),
      })
    },
  })

  for (const range of findPairedBlockHtmlRanges(htmlBlocks)) {
    if (!take(range.from, range.to)) continue
    decorations.push(
      Decoration.replace({
        widget: new HtmlWidget(
          state.sliceDoc(range.from, range.to),
          true,
          options,
          true,
        ),
        block: true,
      }).range(range.from, range.to),
    )
  }

  // Use the same Blockquote ranges as render-block so carets map cleanly and
  // we do not fight Markdoc's generic quote widgets.
  syntaxTree(state).iterate({
    enter(node) {
      if (node.name === "HTMLBlock") {
        const { from, to } = node
        // Do not use insideSkippedNode here — HTMLBlock is the target, not a skip zone.
        if (from >= to || touchesSelection(state, from, to)) return false
        if (occupied.some((range) => from < range.to && to > range.from))
          return false
        occupied.push({ from, to })
        decorations.push(
          Decoration.replace({
            widget: new HtmlWidget(state.sliceDoc(from, to), true, options),
            block: true,
          }).range(from, to),
        )
        return false
      }
      if (node.name !== "Blockquote") return
      if (node.node.parent?.name !== "Document") return
      const { from, to } = node
      if (!take(from, to)) return false
      const quote = state.sliceDoc(from, to)
      const alert = parseAlertBlockquote(quote)
      if (alert) {
        decorations.push(
          Decoration.replace({
            widget: new AlertWidget(alert.type, alert.inner, options),
            block: true,
          }).range(from, to),
        )
        return false
      }
      const stamp = parseTimeBlockquote(quote)
      if (stamp) {
        decorations.push(
          Decoration.replace({
            widget: new TimeQuoteWidget(stamp),
            block: true,
          }).range(from, to),
        )
        return false
      }
      // Not a special quote — leave room for Markdoc's blockquote widget.
      occupied.pop()
    },
  })

  const headings = findTocHeadingRanges(source)
  for (const marker of findTocMarkerRanges(source)) {
    if (!take(marker.from, marker.to)) continue
    decorations.push(
      Decoration.replace({
        widget: new TocWidget(headings),
        block: true,
      }).range(marker.from, marker.to),
    )
  }

  return RangeSet.of(decorations, true)
}

const hackmdBlocks = (options: AssetOptions) =>
  StateField.define<DecorationSet>({
    create(state) {
      return replaceHackmdBlocks(state, options)
    },
    update(decorations, tr) {
      if (
        tr.docChanged ||
        !tr.startState.selection.eq(tr.newSelection) ||
        syntaxTree(tr.startState) !== syntaxTree(tr.state)
      )
        return replaceHackmdBlocks(tr.state, options)
      return decorations
    },
    provide(field) {
      return EditorView.decorations.from(field)
    },
  })

export const richMarkdown = (options: AssetOptions) => {
  const { tableWidget } = options
  const renderCell = (raw: string, parent: HTMLElement) => {
    try {
      renderRichBlock(Markdoc.transform(Markdoc.parse(raw)), parent, options)
      if (!parent.textContent && !parent.querySelector("img")) parent.textContent = raw
    } catch {
      parent.textContent = raw
    }
  }
  return [
    richMarkdoc(language, {
      tableWidget: tableWidget ? (state, from) => tableWidget(state, from, renderCell) : undefined,
      listItemWidget: options.listItemWidget,
      render: (node, parent) => renderRichBlock(node, parent, options),
    }),
    hackmdBlocks(options),
    inlineWidgets(options),
  ]
}
