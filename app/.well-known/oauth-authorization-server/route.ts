import { authorizationServerMetadata } from "@/lib/server/oauth"

export const GET = () =>
  Response.json(authorizationServerMetadata(), {
    headers: {
      "Cache-Control": "public, max-age=60",
      "Access-Control-Allow-Origin": "*",
    },
  })
