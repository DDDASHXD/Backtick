import { createHash } from "node:crypto"

import { oauthRefreshTokens } from "@/lib/db"

const hashValue = (value: string) => createHash("sha256").update(value).digest("hex")

export const OPTIONS = () =>
  new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
    },
  })

export const POST = async (request: Request) => {
  const contentType = request.headers.get("content-type") ?? ""
  let token = ""
  if (contentType.includes("application/json")) {
    const body = (await request.json()) as { token?: string }
    token = typeof body.token === "string" ? body.token : ""
  } else {
    const form = await request.formData()
    const value = form.get("token")
    token = typeof value === "string" ? value : ""
  }
  if (token) {
    await (
      await oauthRefreshTokens()
    ).updateOne(
      { tokenHash: hashValue(token), revokedAt: null },
      { $set: { revokedAt: new Date() } },
    )
  }
  return new Response(null, {
    status: 200,
    headers: {
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": "*",
    },
  })
}
