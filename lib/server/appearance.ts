import { cache } from "react"

import { resolveInstanceAppearance } from "@/lib/appearance"
import { readInstanceAppearance } from "@/lib/db"

export const getInstanceAppearance = cache(async () =>
  resolveInstanceAppearance(await readInstanceAppearance())
)
