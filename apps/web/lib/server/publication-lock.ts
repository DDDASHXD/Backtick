import { randomUUID } from "node:crypto"

import { getDb } from "@/lib/db"

// Publishing checks both collections: a site and a standalone page can own
// the same URL. Guard the read/check/write across app processes, including on
// standalone MongoDB instances where multi-document transactions can't run.
export const withPublicAddressLock = <T>(work: () => Promise<T>) =>
  withDocumentLock("public-addresses", work)

export const withDocumentLock = async <T>(
  _id: string,
  work: () => Promise<T>,
): Promise<T | null> => {
  const collection = (await getDb()).collection<{
    _id: string
    owner: string
    expiresAt: Date
  }>("publication-locks")
  const owner = randomUUID()
  try {
    await collection.updateOne(
      { _id, expiresAt: { $lte: new Date() } },
      { $set: { owner, expiresAt: new Date(Date.now() + 120_000) } },
      { upsert: true },
    )
  } catch (error) {
    if (
      typeof error === "object" &&
      error &&
      "code" in error &&
      error.code === 11000
    )
      return null
    throw error
  }
  try {
    return await work()
  } finally {
    await collection.deleteOne({ _id, owner }).catch((error: unknown) => {
      console.error("Could not release the public address lock.", error)
    })
  }
}
