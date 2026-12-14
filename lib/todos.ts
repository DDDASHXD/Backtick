import { isEmail, normalizeEmail } from "./slug"

export type Person = { id: string; name: string; email: string }
export type Todo = {
  title: string
  done: boolean
  description?: string
  people?: string[]
  remind?: string
}

export function parseTodo(line: string): Todo | null {
  // Skip quoted strings so a description or title can contain the marker itself.
  const match = /^> \[(\{(?:[^"{}]|"(?:[^"\\]|\\.)*")*\})([ x])\] +(.+)$/.exec(
    line
  )
  if (!match || !match[3].trim()) return null
  let config
  try {
    config = JSON.parse(match[1])
  } catch {
    return null
  }
  const { people, description, remind } = config
  if (
    Object.keys(config).some(
      (key) => !["people", "description", "remind"].includes(key)
    ) ||
    (description !== undefined && typeof description !== "string") ||
    (people !== undefined &&
      (!Array.isArray(people) ||
        !people.every(
          (key) =>
            typeof key === "string" &&
            (isEmail(normalizeEmail(key)) || /^[a-f0-9]{24}$/.test(key))
        ))) ||
    (remind !== undefined &&
      (typeof remind !== "string" ||
        !/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d{1,3})?)?(Z|[+-]\d\d:\d\d)$/.test(
          remind
        ) ||
        !Number.isFinite(Date.parse(remind)) ||
        new Date(remind.slice(0, 10)).toISOString().slice(0, 10) !==
          remind.slice(0, 10)))
  )
    return null
  if (people) config.people = [...new Set(people.map(normalizeEmail))]
  return { ...config, title: match[3].trim(), done: match[2] === "x" }
}

export function parseTodoBlock(source: string) {
  const todos = source.split(/\r?\n/).map(parseTodo)
  return todos.every((todo): todo is Todo => todo !== null) ? todos : null
}

export function formatTodo({ title, done, ...config }: Todo) {
  return `> [${JSON.stringify(config)}${done ? "x" : " "}] ${title}`
}

// Resolve legacy IDs on edit without dropping unavailable assignees.
export function resolveAssignees(todo: Todo, members: Person[]): Todo {
  if (!todo.people) return todo
  const emails = todo.people.map(
    (key) => members.find((person) => person.id === key)?.email ?? key
  )
  return { ...todo, people: [...new Set(emails.map(normalizeEmail))] }
}
