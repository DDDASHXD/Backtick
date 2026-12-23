import { memberships, notes, oid, users, workspaces, type NoteDoc } from "../db"
import { grants, itemPath, scopeFor } from "../server/grants"
import { deliverNotification } from "../server/notifications"

async function lookup(plugin: string, id: string) {
  const key = oid(id)
  if (!key) return null
  const note = await (await notes()).findOne(
    { _id: key, deletedAt: null },
    { projection: { content: 0, documentData: 0, documentSearch: 0, yjsState: 0 } },
  )
  return note?.documentType?.startsWith(plugin + ":") ? note : null
}

async function access(note: NoteDoc, id: string) {
  const user = oid(id)
  if (!user) return
  const rights = (await scopeFor(note.workspaceId, user, "grant:direct")).note(note)
  if (rights.read) return rights
}

// A public link alone does not identify a recipient.
export function documentAccess(plugin: string) {
  return {
    async documentReaders(id: string) {
      const note = await lookup(plugin, id)
      if (!note) return []
      const workspaceId = note.workspaceId
      const members = await (await memberships()).distinct("userId", { workspaceId })
      const invited = await (await grants()).distinct("recipient", { workspaceId })
      const ids = [...members, ...invited.filter((v) => v !== null)]
      const people = await (await users()).find(
        { _id: { $in: ids }, disabled: { $ne: true } },
        { projection: { name: 1 } },
      ).toArray()
      const readers = []
      for (const person of people) {
        const userId = String(person._id)
        const rights = await access(note, userId)
        if (rights) readers.push({ id: userId, name: person.name, write: rights.write })
      }
      return readers
    },
    async notifyDocument(input: {
      id: string
      revision: number
      recipient: string
      key: string
      title: string
      body: string
      topic: "reminder" | "mention"
    }) {
      const { id, revision, recipient, key, title, body, topic } = input
      const note = await lookup(plugin, id)
      const recipientId = oid(recipient)
      if (!note || note.revision !== revision || !recipientId) return false
      const rights = await access(note, recipient)
      if (!rights || !(await (await users()).findOne(
        { _id: recipientId, disabled: { $ne: true } }, { projection: { _id: 1 } },
      ))) return false
      const workspace = await (await workspaces()).findOne({ _id: note.workspaceId })
      if (!workspace) return false
      const href = rights.workspace
        ? "/w/" + encodeURIComponent(workspace.slug) + "/note/" + id
        : itemPath("grant:direct", "note", id)
      await deliverNotification(
        { recipientId, title, body, event: { type: topic, href } },
        JSON.stringify([plugin, id, recipient, key]),
      )
      return true
    },
  }
}
