"use client"

import { useId, useRef, useState } from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  Cancel01Icon,
  Edit02Icon,
  Notification01Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons"
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
  PopoverTitle,
} from "@/components/ui/popover"
import { MarkdownField } from "./markdown-field"
import { PersonOption } from "./person-option"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox"
import { Button } from "@/components/ui/button"
import {
  formatTodo,
  resolveAssignees,
  type Person,
  type Todo,
} from "@/lib/todos"

type Save = (todo: Todo) => void
const field =
  "mt-1 block w-full rounded-md border bg-background px-2.5 py-2 font-normal text-foreground focus-visible:outline-ring"
function localTime(value?: string) {
  if (!value) return ""
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16)
}

function AssigneePicker({
  people,
  initial = [],
}: {
  people: Person[]
  initial?: string[]
}) {
  const id = useId()
  const anchor = useRef<HTMLDivElement>(null)
  const [selected, setSelected] = useState<Person[]>(() =>
    initial.map(
      (email) =>
        people.find((person) => person.email === email) ?? {
          id: email,
          email,
          name: "Unavailable member",
        }
    )
  )
  return (
    <div className="grid gap-1">
      <label htmlFor={id}>Assign to</label>
      <Combobox<Person, true>
        multiple
        items={people}
        value={selected}
        onValueChange={setSelected}
        itemToStringLabel={(person) =>
          [person.name, person.email].join(" ").trim()
        }
        itemToStringValue={(person) => person.email}
        isItemEqualToValue={(a, b) => a.email === b.email}
      >
        <div ref={anchor}>
          <ComboboxInput
            id={id}
            clearable={false}
            placeholder="Search by name or email"
            autoComplete="off"
            spellCheck={false}
          />
        </div>
        <ComboboxContent anchor={anchor}>
          <ComboboxEmpty className="px-3 py-3 text-sm text-muted-foreground empty:p-0">
            {people.length
              ? "No matching members"
              : "No eligible workspace members"}
          </ComboboxEmpty>
          <ComboboxList>
            {(person: Person) => (
              <ComboboxItem key={person.email} value={person}>
                <PersonOption person={person} />
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
      {selected.length > 0 && (
        <div className="mt-1 flex flex-wrap gap-1.5">
          {selected.map((person) => (
            <span
              key={person.email}
              className="inline-flex max-w-full items-center gap-1 rounded-full bg-muted pl-2.5 pr-1 py-0.5 text-xs"
            >
              <input type="hidden" name="people" value={person.email} />
              <span className="truncate">{person.name}</span>
              <button
                type="button"
                aria-label={`Remove ${person.name}`}
                className="grid size-5 shrink-0 place-items-center rounded-full hover:bg-background"
                onClick={() =>
                  setSelected(
                    selected.filter((item) => item.email !== person.email)
                  )
                }
              >
                <HugeiconsIcon icon={Cancel01Icon} size={13} />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

function Editor({
  todo,
  people,
  save,
}: {
  todo: Todo
  people: Person[]
  save: Save
}) {
  const [open, setOpen] = useState(false)
  const [error, setError] = useState("")
  return (
    <Popover
      open={open}
      onOpenChange={(value) => {
        setOpen(value)
        setError("")
      }}
    >
      <PopoverTrigger
        aria-label={`Edit ${todo.title}`}
        className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-2"
      >
        <HugeiconsIcon icon={Edit02Icon} size={16} />
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="max-h-[min(85dvh,var(--available-height))] w-[min(22rem,92vw)] overflow-auto rounded-xl p-4 shadow-lg"
      >
        <PopoverTitle>Edit to-do</PopoverTitle>
        <form
          className="grid gap-3 text-sm font-medium"
          onSubmit={(event) => {
            event.preventDefault()
            event.stopPropagation()
            const data = new FormData(event.currentTarget)
            const title = String(data.get("title")).trim()
            const description = String(data.get("description")).trim()
            const selected = data.getAll("people").map(String)
            const time = String(data.get("time"))
            if (!title) return setError("Enter a title.")
            if (
              time &&
              !selected.some((email) =>
                people.some((person) => person.email === email)
              )
            )
              return setError("Choose someone to receive the reminder.")
            if (time && localTime(time) !== time)
              return setError("Choose a valid local time.")
            save({
              title,
              done: data.has("done"),
              description: description || undefined,
              people: selected.length ? selected : undefined,
              remind:
                time === localTime(todo.remind)
                  ? todo.remind
                  : time
                    ? new Date(time).toISOString()
                    : undefined,
            })
            setOpen(false)
          }}
        >
          <label>
            Title
            <MarkdownField
              singleLine
              className={field}
              name="title"
              required
              defaultValue={todo.title}
            />
          </label>
          <label>
            Description
            <MarkdownField
              name="description"
              rows={3}
              className={field}
              defaultValue={todo.description}
              placeholder="Add details…"
            />
          </label>
          <AssigneePicker people={people} initial={todo.people} />
          <label>
            Remind assignees
            <input
              className={field}
              name="time"
              type="datetime-local"
              defaultValue={localTime(todo.remind)}
            />
            <span className="text-xs font-normal text-muted-foreground">
              Local time · {Intl.DateTimeFormat().resolvedOptions().timeZone}
            </span>
          </label>
          {error && (
            <span role="alert" className="text-destructive">
              {error}
            </span>
          )}
          <div className="flex items-center gap-2">
            <label className="mr-auto flex items-center gap-2">
              <input
                name="done"
                className="accent-primary"
                type="checkbox"
                defaultChecked={todo.done}
              />
              Done
            </label>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button size="sm" type="submit">
              Save
            </Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  )
}

export function TodoCards({
  ref,
  todos,
  people = [],
  change,
}: {
  ref?: React.Ref<HTMLDivElement>
  todos: Todo[]
  people?: Person[]
  change?: (index: number, line: string) => void
}) {
  return (
    <div ref={ref} className="not-prose my-2 grid gap-2 font-sans text-sm leading-5 text-foreground whitespace-normal">
      {todos.map((source, index) => {
        const todo = resolveAssignees(source, people)
        const save = (next: Todo) => change?.(index, formatTodo(next))
        return (
          <div
            key={index}
            className="flex items-start gap-3 rounded-2xl border border-border/60 bg-muted/55 py-3 pr-2 pl-4"
          >
            <button
              type="button"
              role="checkbox"
              aria-checked={todo.done}
              aria-label={todo.title}
              disabled={!change}
              onClick={() => save({ ...todo, done: !todo.done })}
              className="mt-1.5 grid size-5 shrink-0 place-items-center rounded-full border-[1.5px] border-muted-foreground/60 enabled:hover:border-primary focus-visible:ring-2 aria-checked:border-violet-600 aria-checked:bg-violet-600 aria-checked:text-white"
            >
              {todo.done && (
                <HugeiconsIcon icon={Tick02Icon} size={14} strokeWidth={3} />
              )}
            </button>
            <div className="min-w-0 flex-1 py-1 wrap-anywhere">
              <div className="text-base leading-6 font-semibold">
                {todo.title}
              </div>
              {todo.description && (
                <div className="mt-0.5 whitespace-pre-wrap text-muted-foreground">
                  {todo.description}
                </div>
              )}
              {todo.people?.length || todo.remind ? (
                <div className="mt-2 flex flex-wrap gap-1.5 text-xs font-medium">
                  {todo.people?.map((email) => (
                    <span
                      key={email}
                      className="rounded-full bg-background px-2.5 py-1 ring-1 ring-border/60"
                    >
                      {people.find((p) => p.email === email)?.name ??
                        "Unavailable member"}
                    </span>
                  ))}
                  {todo.remind && (
                    <time
                      dateTime={todo.remind}
                      suppressHydrationWarning
                      className="inline-flex items-center gap-1.5 rounded-full bg-violet-500/10 px-2.5 py-1 text-violet-700 dark:text-violet-300"
                    >
                      <HugeiconsIcon icon={Notification01Icon} size={13} />
                      {new Date(todo.remind).toLocaleString(undefined, {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </time>
                  )}
                </div>
              ) : null}
            </div>
            {change && (
              <Editor
                key={formatTodo(todo)}
                todo={todo}
                people={people}
                save={save}
              />
            )}
          </div>
        )
      })}
    </div>
  )
}
