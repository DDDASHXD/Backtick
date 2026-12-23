export function transport(id: string) {
  return (init: RequestInit = {}, query?: string | URLSearchParams) => {
    const headers = new Headers(init.headers)
    headers.set("X-Backtick", "plugins")
    const suffix = query ? "?" + new URLSearchParams(query) : ""
    return fetch("/api/extensions/" + id + suffix, { ...init, headers })
  }
}
