import { protectedResourceMetadata } from "@/lib/server/oauth"

export const GET = () =>
  Response.json(protectedResourceMetadata(), {
    headers: {
      "Cache-Control": "public, max-age=60",
      "Access-Control-Allow-Origin": "*",
    },
  })
