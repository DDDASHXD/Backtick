export const sidebarCookieName = "whackmd_sidebar"

export const rememberSidebar = (collapsed: boolean) => {
  const maxAge = 60 * 60 * 24 * 365
  const secure = window.location.protocol === "https:" ? "; Secure" : ""
  document.cookie = `${sidebarCookieName}=${collapsed ? "collapsed" : "expanded"}; Path=/; Max-Age=${maxAge}; SameSite=Lax${secure}`
}
