import assert from "node:assert/strict"
import { test } from "node:test"
import { renderToStaticMarkup } from "react-dom/server"
import { ExperimentalsContext } from "../components/experimentals"
import { MarkdownView } from "../components/markdown-view"
import { defaultExperimentals } from "../lib/experimentals"
import { parseTodo, formatTodo, resolveAssignees } from "../lib/todos"
import { dueTodos } from "../lib/server/todo-reminders"

const todo = {
  title: "Call Ada",
  done: false,
  description: 'Review "A"\nNext {steps}',
  people: ["ada@example.org"],
  remind: "2026-12-14T11:00:00Z",
}
const line = formatTodo(todo)
test("to-do syntax round trips and leaves ordinary tasks alone", () => {
  assert.deepEqual(parseTodo(line), todo)
  assert.equal(formatTodo({ title: "Task", done: true }), "- [{}x] Task")
  for (const invalid of [
    "- [ ] Task",
    "> [{} ] Task",
    '- [{"people":true} ] Task',
    '- [{"remind":"tomorrow"} ] Task',
    "- [{bad} ] Task",
  ])
    assert.equal(parseTodo(invalid), null)
})
test("adjacent cards render only when enabled and display text safely", () => {
  const content = "- [ ] Ordinary task\n" + line + "\n- [{}x] <b>Done</b>"
  const render = (todos: boolean) =>
    renderToStaticMarkup(
      <ExperimentalsContext.Provider value={{ ...defaultExperimentals, todos }}>
        <MarkdownView
          content={content}
          people={[
            {
              id: "123456789012345678901234",
              email: todo.people[0],
              name: "Ada",
            },
          ]}
          onTodoChange={() => {}}
        />
      </ExperimentalsContext.Provider>
    )
  assert.doesNotMatch(render(false), /role="checkbox"/)
  const html = render(true)
  assert.match(html, /type="checkbox"/)
  assert.match(html, /aria-checked="false"/)
  assert.match(html, /aria-checked="true"/)
  assert.match(html, /&lt;b&gt;Done/)
  assert.match(html, />Ada</)
})
test("reminders ignore examples, completed cards and future or expired times", () => {
  const now = Date.parse(todo.remind)
  const source = [
    "---",
    line,
    "---",
    "~~~",
    line,
    "~~~",
    "",
    line.replace("-", ">"),
    "",
    "- [ ] Ordinary task",
    line,
    formatTodo({ ...todo, done: true }),
  ].join("\n")
  assert.deepEqual(dueTodos(source, now), [todo])
  assert.deepEqual(dueTodos(source, now - 1), [])
  assert.deepEqual(dueTodos(source, now + 86400000), [])
})

test("legacy assignments convert to unique normalized emails on edit", () => {
  const id = "123456789012345678901234"
  const parsed = parseTodo(
    formatTodo({ ...todo, people: [id, "Ada@Example.org"] })
  )
  assert.ok(parsed)
  assert.deepEqual(
    resolveAssignees(parsed, [{ id, email: "ada@example.org", name: "Ada" }]),
    todo
  )
  assert.equal(parseTodo('- [{"people":["bad"]} ] Task'), null)
})
