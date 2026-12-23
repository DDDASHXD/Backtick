"use server"
import { notifyMentions } from "./mentions"
import { emailsIn } from "@/lib/mentions"
import { ObjectId } from "mongodb"
import { getDb, notes, oid, toNote } from "@/lib/db"
import { canReadNote, canManageNote } from "@/lib/permissions"
import { getCurrentUser } from "./session"
import { membershipFor, publicUser } from "./queries"
import {
  reactions,
  validAnchor,
  type Change,
  type Thread,
} from "@/lib/annotations"

export async function annotations(noteId: string, change?: Change) {
  const user = await getCurrentUser()
  const id = typeof noteId === "string" && oid(noteId)
  const note = id && (await (await notes()).findOne({ _id: id }))
  if (!user || !note) throw Error("Unavailable note")
  const member = await membershipFor(user._id, note.workspaceId)
  const viewer = publicUser(user)
  const record = toNote(note, false)
  if (!member || !canReadNote(viewer, record, member))
    throw Error("Access denied")
  const manager = canManageNote(viewer, record, member)
  const collection = (await getDb()).collection<
    Omit<Thread, "id"> & { noteId: ObjectId }
  >("annotations")
  const scope = { noteId: note._id }
  if (change) {
    const body =
      "body" in change && typeof change.body === "string"
        ? change.body.trim()
        : ""
    if (
      ["create", "reply", "edit"].includes(change.type) &&
      (!body || body.length > 2000)
    )
      throw Error("Invalid comment")
    const message = {
      id: new ObjectId().toString(),
      body,
      time: Date.now(),
      userId: viewer.id,
      name: viewer.name,
      avatarUrl: viewer.avatarUrl,
    }
    if (change.type === "create") {
      const a = change.anchor
      if (!validAnchor(a)) throw Error("Invalid anchor")
      const { quote, from, before, after, key } = a
      await collection.insertOne(
        {
          ...scope,
          anchor: { quote, from, before, after, key },
          messages: [message],
          resolved: false,
        },
        { ignoreUndefined: true },
      )
    } else {
      const threadId = typeof change.id === "string" && oid(change.id)
      if (!threadId) throw Error("Invalid thread")
      const filter = { ...scope, _id: threadId }
      let result
      if (
        change.type === "react" &&
        typeof change.messageId === "string" &&
        reactions.includes(change.emoji) &&
        typeof change.add === "boolean"
      ) {
        const path = "messages.$.reactions." + change.emoji
        result = await collection.updateOne(
          { ...filter, "messages.id": change.messageId },
          change.add
            ? { $addToSet: { [path]: viewer.id } }
            : { $pull: { [path]: viewer.id } },
        )
      } else if (change.type === "reply") {
        result = await collection.updateOne(
          { ...filter, resolved: false, "messages.499": { $exists: false } },
          { $push: { messages: message } },
        )
      } else if (
        change.type === "resolve" &&
        typeof change.resolved === "boolean"
      ) {
        result = await collection.updateOne(filter, {
          $set: { resolved: change.resolved },
        })
      } else if (
        (change.type === "delete" || change.type === "edit") &&
        typeof change.messageId === "string"
      ) {
        const target = {
          id: change.messageId,
          ...(manager && change.type === "delete" ? {} : { userId: viewer.id }),
        }
        const match = { ...filter, messages: { $elemMatch: target } }
        if (change.type === "edit") {
          result = await collection.updateOne(match, {
            $set: { "messages.$.body": body },
          })
        } else {
          const removed = await collection.deleteOne({
            ...match,
            "messages.0.id": change.messageId,
          })
          result = removed.deletedCount
            ? { matchedCount: removed.deletedCount }
            : await collection.updateOne(
                { ...match, "messages.0.id": { $ne: change.messageId } },
                { $pull: { messages: target } },
              )
        }
      }
      if (!result?.matchedCount) throw Error("Comment unavailable")
    }
    if (change.type === "create" || change.type === "reply") {
      await notifyMentions(
        note,
        new Map([...emailsIn(body)].map((email) => [email, message.id])),
        viewer.name,
      ).catch(console.error)
    }
  }
  const docs = await collection.find(scope).sort({ _id: 1 }).toArray()
  return docs
    .filter((d) => d.messages.length)
    .map(({ _id, anchor, messages, resolved }): Thread => ({
      id: _id.toString(),
      anchor,
      messages,
      resolved,
    }))
}
