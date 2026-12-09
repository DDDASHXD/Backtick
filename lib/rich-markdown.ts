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
  findColorBlockRanges,
  type ColorBlockType,
} from "@/lib/markdown-color-blocks"
import {
  EMOJI_SHORTCODE,
  emojiFromShortcode,
  expandEmojiShortcodes,
} from "@/lib/markdown-emoji"
import { withReaderAssetQuery } from "@/lib/reader-assets"
import richMarkdoc from "@/lib/vendor/codemirror-rich-markdoc/index"
import { touchesSelection } from "@/lib/vendor/codemirror-rich-markdoc/render-block"

const language = yamlFrontmatter({
  content: markdown({ codeLanguages: languages, extensions: GFM }),
})

type AssetOptions = { assetQuery?: string; uploadOrigin?: string }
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
])

// Render only the Markdown elements we support; never insert generated HTML
// or forward arbitrary attributes from a note.
export const renderRichBlock = (
  node: RenderableTreeNode,
  parent: HTMLElement,
  options: AssetOptions,
) => {
  if (!Markdoc.Tag.isTag(node)) {
    if (typeof node === "string" || typeof node === "number")
      parent.append(expandEmojiShortcodes(String(node)))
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
  // Links inside a block enter editing when clicked, just like the rest of the block.
  const tag = node.name === "a" ? "span" : node.name
  const element =
    safeBlockTags.has(tag) || tag === "span"
      ? document.createElement(tag)
      : parent
  if (node.name === "a") element.className = "cm-markdoc-link"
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
    return aside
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

const insideSkippedNode = (state: EditorState, pos: number) => {
  let node = syntaxTree(state).resolveInner(pos, 1) as {
    name: string
    parent: typeof node | null
  } | null
  while (node) {
    if (codeFenceNames.has(node.name)) return true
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
        for (const { from, to } of visibleRanges) {
          syntaxTree(state).iterate({
            from,
            to,
            enter(node) {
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
            if (insideSkippedNode(state, start)) continue
            widgets.push(
              Decoration.replace({
                widget: new EmojiWidget(emoji),
              }).range(start, end),
            )
          }
        }
        return Decoration.set(widgets, true)
      }
    },
    { decorations: (plugin) => plugin.decorations },
  )

const replaceColorBlocks = (state: EditorState, options: AssetOptions) => {
  const decorations: Range<Decoration>[] = []
  for (const block of findColorBlockRanges(state.doc.toString())) {
    if (insideSkippedNode(state, block.from)) continue
    if (touchesSelection(state, block.from, block.to)) continue
    decorations.push(
      Decoration.replace({
        widget: new ColorBlockWidget(block.type, block.inner, options),
        block: true,
      }).range(block.from, block.to),
    )
  }
  return RangeSet.of(decorations, true)
}

const colorBlocks = (options: AssetOptions) =>
  StateField.define<DecorationSet>({
    create(state) {
      return replaceColorBlocks(state, options)
    },
    update(decorations, tr) {
      if (
        tr.docChanged ||
        !tr.startState.selection.eq(tr.newSelection) ||
        syntaxTree(tr.startState) !== syntaxTree(tr.state)
      )
        return replaceColorBlocks(tr.state, options)
      return decorations
    },
    provide(field) {
      return EditorView.decorations.from(field)
    },
  })

export const richMarkdown = (options: AssetOptions) => [
  richMarkdoc(language, {
    render: (node, parent) => renderRichBlock(node, parent, options),
  }),
  colorBlocks(options),
  inlineWidgets(options),
]
