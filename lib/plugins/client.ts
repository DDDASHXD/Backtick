export async function call<T = unknown>(
  op: string,
  args: object = {},
): Promise<T> {
  const res = await fetch("/api/plugins", {
    method: "POST",
    headers: { "X-Backtick": "plugins", "Content-Type": "application/json" },
    body: JSON.stringify({ ...args, op }),
  })
  const data = await res.json().catch(() => null)
  if (!res.ok) throw Error(data?.error ?? "Access denied")
  if (
    [
      "enable",
      "disable",
      "install",
      "remove",
      "rollback",
      "writeSettings",
    ].includes(op)
  )
    window.dispatchEvent(new Event("extensions-changed"))
  if (op === "writeSettings")
    window.dispatchEvent(new Event("extension-preferences"))
  return data
}
export function encode(file: File, maxBytes = 1050000): Promise<string> {
  if (file.size > maxBytes) return Promise.reject(Error("File exceeds the upload limit"))
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(",")[1])
    reader.onerror = () => reject(Error("Unable to read file"))
    reader.readAsDataURL(file)
  })
}
