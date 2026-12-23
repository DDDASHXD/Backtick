import { llmFull, textResponse } from "@/lib/llm-text"

export const dynamic = "force-static"

export const GET = async () => textResponse(await llmFull())
