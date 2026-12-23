import { WidgetType, type EditorView } from "@codemirror/view"
import { isolateHistory } from "@codemirror/commands"
import { createRoot, type Root } from "react-dom/client"
import { parseTodo, type Person, type Todo } from "@/lib/todos"
import { TodoCards } from "./todo-cards"

export function todoWidget(source: string, from: number, people: Person[]) {
  const todo = parseTodo(source)
  return todo && new TodoWidget(source, from, people, todo)
}

class TodoWidget extends WidgetType {
  private root?: Root
  constructor(
    readonly source: string,
    readonly from: number,
    readonly people: Person[],
    readonly todo: Todo
  ) {
    super()
  }
  eq(other: TodoWidget) {
    return (
      this.from === other.from &&
      this.source === other.source &&
      this.people === other.people
    )
  }
  toDOM(view: EditorView) {
    const element = view.dom.ownerDocument.createElement("div")
    // Keep card margins inside the border box CodeMirror measures for clicks.
    element.style.display = "flow-root"
    this.root = createRoot(element)
    const change = (_: number, insert: string) => {
      if (
        view.state.readOnly ||
        view.state.sliceDoc(this.from, this.from + this.source.length) !==
          this.source
      )
        return
      view.dispatch({
        changes: { from: this.from, to: this.from + this.source.length, insert },
        annotations: isolateHistory.of("full"),
      })
    }
    this.root.render(
      <TodoCards
        ref={(node) => {
          // React can mount the cards after CodeMirror measures the empty root.
          if (node) view.requestMeasure()
        }}
        todos={[this.todo]}
        people={this.people}
        change={view.state.readOnly ? undefined : change}
      />
    )
    return element
  }
  destroy() {
    const root = this.root
    queueMicrotask(() => root?.unmount())
  }
}
