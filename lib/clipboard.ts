export const copyText = async (text: string) => {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // The Clipboard API can be unavailable on self-hosted HTTP instances.
    const active = document.activeElement
    const field = document.createElement("textarea")
    field.value = text
    field.readOnly = true
    field.style.position = "fixed"
    field.style.opacity = "0"
    document.body.append(field)
    field.focus({ preventScroll: true })
    field.select()
    try {
      return typeof document.execCommand === "function" && document.execCommand("copy")
    } catch {
      return false
    } finally {
      field.remove()
      if (active instanceof HTMLElement) active.focus({ preventScroll: true })
    }
  }
}
