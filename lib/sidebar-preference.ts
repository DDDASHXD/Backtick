export const sidebarCookieName = "backtick_sidebar"

export const getSidebarAutoCollapseScope = (pathname: string) => {
  const [area, workspace, section, noteId] = pathname.split("/").filter(Boolean)

  // The Settings link goes to /admin for admins; both routes share settings navigation.
  if (area === "settings" || area === "admin") return "/settings"
  if (area === "shared" && workspace === "note" && section)
    return `/shared/note/${section}`
  if (area !== "w" || !workspace) return null
  if (section === "settings") return `/w/${workspace}/settings`
  if (section === "note" && noteId) return `/w/${workspace}/note/${noteId}`
  return null
}

export const rememberSidebar = (collapsed: boolean) => {
  const maxAge = 60 * 60 * 24 * 365
  const secure = window.location.protocol === "https:" ? "; Secure" : ""
  document.cookie = `${sidebarCookieName}=${collapsed ? "collapsed" : "expanded"}; Path=/; Max-Age=${maxAge}; SameSite=Lax${secure}`
}
