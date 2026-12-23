const maxAge = 60 * 60 * 24 * 365

export const lastWorkspaceCookieName = (userId: string) =>
  `backtick_last_workspace_${userId}`

export const rememberWorkspace = (userId: string, workspaceId: string) => {
  const secure = window.location.protocol === "https:" ? "; Secure" : ""
  document.cookie = `${lastWorkspaceCookieName(userId)}=${workspaceId}; Path=/; Max-Age=${maxAge}; SameSite=Lax${secure}`
}
