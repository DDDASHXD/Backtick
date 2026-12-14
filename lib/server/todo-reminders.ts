import { createHash } from "node:crypto"
import { ObjectId } from "mongodb"
import remarkParse from "remark-parse"
import { unified } from "unified"
import {
  memberships,
  notes,
  readExperimentals,
  users,
  workspaces,
} from "@/lib/db"
import { maskMarkdownFrontmatter } from "@/lib/markdown-frontmatter"
import { canReadNote } from "@/lib/permissions"
import { parseTodoBlock, type Todo } from "@/lib/todos"
import { deliverNotification } from "./notifications"

const parser = unified().use(remarkParse)

export function dueTodos(content: string, now: number) {
  const source = maskMarkdownFrontmatter(content).replace(/^\uFEFF/, "")
  const due: Todo[] = []
  for (const node of parser.parse(source).children) {
    if (node.type !== "blockquote" || !node.position) continue
    const block = source.slice(
      node.position.start.offset,
      node.position.end.offset
    )
    for (const todo of parseTodoBlock(block) ?? []) {
      if (todo.done || !todo.remind || !todo.people?.length) continue
      const age = now - Date.parse(todo.remind)
      if (age >= 0 && age < 86400000) due.push(todo)
    }
  }
  return due
}

export async function runReminders(now = Date.now()) {
  if (!(await readExperimentals()).todos) return
  const collection = await notes()
  const candidates = collection.find(
    { deletedAt: null, content: /"remind"\s*:/ },
    { projection: { yjsState: 0, gitSync: 0 } }
  )
  for await (const note of candidates) {
    const due = dueTodos(note.content, now)
    if (!due.length) continue
    const workspaceId = note.workspaceId
    const space = await (await workspaces()).findOne({ _id: workspaceId })
    if (!space) continue
    const keys = [...new Set(due.flatMap((todo) => todo.people ?? []))]
    const legacyIds = keys
      .filter((key) => ObjectId.isValid(key))
      .map((key) => new ObjectId(key))
    const active = await (
      await users()
    )
      .find(
        {
          $or: [{ email: { $in: keys } }, { _id: { $in: legacyIds } }],
          disabled: { $ne: true },
          remindersEnabled: { $ne: false },
        },
        { projection: { email: 1 } }
      )
      .toArray()
    const members = await (
      await memberships()
    )
      .find({ workspaceId, userId: { $in: active.map((user) => user._id) } })
      .toArray()
    const href = `/w/${encodeURIComponent(space.slug)}/note/${note._id}`
    for (const member of members) {
      const recipientId = member.userId
      const id = recipientId.toString()
      const user = active.find((user) => user._id.equals(recipientId))
      if (
        !user ||
        !canReadNote(
          { id },
          { ...note, createdBy: note.createdBy.toString(), deletedAt: null },
          member
        )
      )
        continue
      for (const todo of due) {
        if (!todo.people?.includes(user.email) && !todo.people?.includes(id))
          continue
        const titleHash = createHash("sha256").update(todo.title).digest("hex")
        const key = `todo:${note._id}:${id}:${Date.parse(todo.remind!)}:${titleHash}`
        await deliverNotification(
          {
            recipientId,
            title: `Reminder · ${space.name}`,
            body: `${todo.title} — ${note.title || "Untitled"}`,
            event: { type: "reminder", href },
          },
          key
        )
      }
    }
  }
}

export function startReminders() {
  const tick = async () => {
    try {
      await runReminders()
    } catch (error) {
      console.error("[reminders] Could not process reminders", error)
    } finally {
      setTimeout(tick, 60000).unref()
    }
  }
  void tick()
}
