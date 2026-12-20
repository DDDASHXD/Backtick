import { ObjectId } from "mongodb"
import {
  oid,
  memberships,
  notes,
  users,
  workspaces,
  type NoteDoc,
} from "@/lib/db"
import { emailsIn } from "@/lib/mentions"
import { canReadNote } from "@/lib/permissions"
import { sharedItemPath } from "@/lib/paths"
import { grants, noteAccessTree } from "./grants"
import { deliverNotification } from "./notifications"

// A link alone never makes someone a mention recipient. Prefer the workspace
// route when the person can open it, even if they also have a personal grant.
async function mentionAccess(noteId: ObjectId, recipients?: ObjectId[]) {
  const access = new Map<string, "workspace" | "shared">()
  const tree = await noteAccessTree(noteId)
  if (!tree) return access
  const { note, parents } = tree
  const { workspaceId } = note
  const [members, shared] = await Promise.all([
    (await memberships())
      .find({ workspaceId, ...(recipients && { userId: { $in: recipients } }) })
      .toArray(),
    (await grants()).distinct("recipient", {
      workspaceId,
      recipient: recipients ? { $in: recipients } : { $ne: null },
      $or: [
        { kind: "note", target: noteId },
        { kind: "folder", target: { $in: parents.map((f) => f._id) } },
      ],
    }),
  ])
  for (const id of shared) if (id) access.set(String(id), "shared")
  const record = { ...note, createdBy: String(note.createdBy), deletedAt: null }
  for (const member of members) {
    const id = String(member.userId)
    if (canReadNote({ id }, record, member)) access.set(id, "workspace")
  }
  return access
}

export async function mentionReaders(note: { id: string }) {
  const access = await mentionAccess(oid(note.id)!)
  const ids = [...access.keys()].map((id) => new ObjectId(id))
  const readers = await (
    await users()
  )
    .find(
      { _id: { $in: ids }, disabled: { $ne: true } },
      { projection: { name: 1, email: 1 } },
    )
    .sort({ name: 1 })
    .toArray()
  return readers.map(({ _id, name, email }) => ({
    id: String(_id),
    name,
    email,
  }))
}

export function pendingMentions(
  previous: Pick<NoteDoc, "content" | "pendingMentions">,
  content: string,
  now = Date.now(),
) {
  const before = emailsIn(previous.content)
  const after = emailsIn(content)
  const pending = (previous.pendingMentions ?? []).filter((item) =>
    after.has(item.email),
  )
  for (const email of after)
    if (!before.has(email))
      pending.push({ email, id: new ObjectId(), due: new Date(now + 60000) })
  return pending
}

export async function notifyMentions(
  note: NoteDoc,
  targets: Map<string, string>,
  author?: string,
) {
  if (!targets.size || note.deletedAt) return
  const workspaceId = note.workspaceId
  const space = await (await workspaces()).findOne({ _id: workspaceId })
  if (!space) return
  const readers = await (
    await users()
  )
    .find(
      { email: { $in: [...targets.keys()] }, disabled: { $ne: true } },
      { projection: { email: 1 } },
    )
    .toArray()
  if (!readers.length) return
  const access = await mentionAccess(note._id, readers.map((r) => r._id))
  for (const { email, _id: recipientId } of readers) {
    const route = access.get(String(recipientId))
    if (!route) continue
    await deliverNotification(
      {
        recipientId,
        title: author
          ? author + " mentioned you in a comment"
          : "You were mentioned in a note",
        body: note.title || "Untitled",
        event: {
          type: "mention",
          href: route === "workspace"
            ? `/w/${encodeURIComponent(space.slug)}/note/${note._id}`
            : sharedItemPath("note", String(note._id)),
        },
      },
      `mention:${targets.get(email)}:${recipientId}`,
    )
  }
}

type Flush = (id: string) => Promise<void>
export async function runMentions(now = new Date(), flush?: Flush) {
  const collection = await notes()
  for await (const { _id } of collection.find(
    {
      deletedAt: null,
      "pendingMentions.due": { $lte: now },
    },
    { projection: { _id: 1 } },
  )) {
    await flush?.(String(_id))
    const note = await collection.findOne({ _id, deletedAt: null })
    if (!note?.pendingMentions?.length) continue
    const due = note.pendingMentions.filter((item) => item.due <= now)
    const current = emailsIn(note.content)
    await notifyMentions(
      note,
      new Map(
        due
          .filter((item) => current.has(item.email))
          .map((item) => [item.email, String(item.id)]),
      ),
    )
    await collection.updateOne(
      { _id: note._id },
      {
        $pull: { pendingMentions: { id: { $in: due.map((item) => item.id) } } },
      },
    )
  }
}

export function startMentions(flush?: Flush) {
  async function tick() {
    try {
      await runMentions(new Date(), flush)
    } catch (error) {
      console.error("Mention delivery failed", error)
    } finally {
      setTimeout(tick, 2000).unref()
    }
  }
  void tick()
}
