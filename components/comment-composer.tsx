"use client"
import * as React from "react"
import { EditorState } from "@codemirror/state"
import { EditorView, keymap, placeholder } from "@codemirror/view"
import { autocompletion, completionKeymap } from "@codemirror/autocomplete"
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands"
import { richMarkdown } from "@/lib/rich-markdown"
import { slashMenuLanguageData } from "@/lib/markdown-slash-menu"
import { markdownEmojiCompletion } from "@/lib/markdown-emoji-menu"
import type { Person } from "@/lib/todos"
import type { Root, Element, ElementContent } from "hast"
import { useMentions, mentionWidgets, mentionClassName } from "./mentions"
import { remarkEmoji } from "@/lib/markdown-emoji"
import Markdown from "react-markdown"
import { mentionPattern } from "@/lib/mentions"

export function CommentMarkdown({
  body,
  people,
}: {
  body: string
  people: Person[]
}) {
  const names = new Map(people.map((p) => [p.email.toLowerCase(), p.name]))
  return (
    <div className="comment-markdown wrap-anywhere">
      <Markdown
        skipHtml
        components={{ img: ({ alt }) => alt }}
        remarkPlugins={[remarkEmoji]}
        rehypePlugins={[
          () => (tree: Root) => {
            function decorate(node: Root | Element) {
              if (
                node.type === "element" &&
                ["code", "pre"].includes(node.tagName)
              )
                return
              for (const child of node.children) {
                if (child.type === "element") decorate(child)
              }
              if (node.type !== "element") return
              node.children = node.children.flatMap(
                (child): ElementContent[] => {
                  if (child.type !== "text") return [child]
                  const parts: ElementContent[] = []
                  let start = 0
                  for (const match of child.value.matchAll(mentionPattern)) {
                    const name = names.get(match[1].toLowerCase())
                    if (!name) continue
                    if (match.index > start)
                      parts.push({
                        type: "text",
                        value: child.value.slice(start, match.index),
                      })
                    parts.push({
                      type: "element",
                      tagName: "span",
                      properties: {
                        className: mentionClassName.split(" "),
                        title: match[1],
                      },
                      children: [{ type: "text", value: "@" + name }],
                    })
                    start = match.index + match[0].length
                  }
                  if (!start) return [child]
                  if (start < child.value.length)
                    parts.push({
                      type: "text",
                      value: child.value.slice(start),
                    })
                  return parts
                },
              )
            }
            decorate(tree)
          },
        ]}
      >
        {body}
      </Markdown>
    </div>
  )
}

export function CommentComposer({
  initial,
  people,
  onChange,
  cancel,
  pending,
}: {
  initial: string
  people: Person[]
  onChange: (text: string) => void
  cancel: () => void
  pending: boolean
}) {
  const host = React.useRef<HTMLDivElement>(null)
  const { extension, menu } = useMentions(people)
  const dismiss = React.useEffectEvent(cancel)
  const initialText = React.useRef(initial)
  React.useEffect(() => {
    const parent = host.current!
    const view = new EditorView({
      parent,
      doc: initialText.current,
      extensions: [
        richMarkdown({}),
        mentionWidgets(people),
        extension,
        EditorView.lineWrapping,
        placeholder("Add a comment…"),
        EditorView.contentAttributes.of({ "aria-label": "Comment" }),
        history(),
        autocompletion({ icons: false }),
        slashMenuLanguageData(() => false),
        EditorState.languageData.of(() => [
          { autocomplete: markdownEmojiCompletion },
        ]),
        EditorState.changeFilter.of((tr) => tr.newDoc.length <= 2000),
        keymap.of([
          ...completionKeymap,
          {
            key: "Escape",
            run: () => {
              dismiss()
              return true
            },
          },
          {
            key: "Enter",
            run: () => {
              parent.closest("form")?.requestSubmit()
              return true
            },
          },
          {
            key: "Shift-Enter",
            run: (v) => {
              v.dispatch(v.state.replaceSelection("\n"))
              return true
            },
          },
          ...historyKeymap,
          ...defaultKeymap,
        ]),
        EditorView.updateListener.of((u) => {
          if (u.docChanged) {
            initialText.current = u.state.doc.toString()
            onChange(initialText.current)
          }
        }),
      ],
    })
    view.focus()
    return () => view.destroy()
  }, [extension, people, onChange])
  return (
    <>
      <div
        inert={pending}
        ref={host}
        className="editor-rich comment-input min-w-0 text-sm"
      />
      {menu}
    </>
  )
}
