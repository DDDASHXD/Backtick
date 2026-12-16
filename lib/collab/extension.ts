import { clientModule } from "../plugins/client-module"
import { Lifetime } from "../plugins/runtime"
import { fetchCollabToken } from "./provider"
import type { EditorView } from "@codemirror/view"
export async function bindProvider(
  noteId: string,
  shareSlug: string | null | undefined,
  source: EditorView,
  rich: EditorView,
  signal: AbortSignal,
) {
  const res = await fetch("/api/extensions/provider", {
    signal,
    cache: "no-store",
  })
  if (!res.ok) throw Error("Unable to resolve collaboration provider")
  const provider = await res.json()
  if (!provider) return false
  const module = { exports: clientModule(provider.client) }
  if (!module.exports.collaboration)
    throw Error("Missing collaboration binding")
  const life = new Lifetime(provider.id)
  if (signal.aborted) return true
  signal.addEventListener("abort", () => void life.close(), { once: true })
  const auth = await fetchCollabToken(noteId, shareSlug)
  if (!auth || signal.aborted) throw Error("No collaboration session")
  await life.start(module.exports.collaboration, { source, rich, noteId, auth })
  return true
}
