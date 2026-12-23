import { resolveFromRepoRoot } from "@/lib/repo-root"

export const uploadDir = () => resolveFromRepoRoot(process.env.UPLOAD_DIR || "uploads")
