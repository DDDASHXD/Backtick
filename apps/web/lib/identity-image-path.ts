export type IdentityImageKind = "account" | "workspace" | "banner"

export const isIdentityImageKind = (kind: string): kind is IdentityImageKind =>
  kind === "account" || kind === "workspace" || kind === "banner"

export const identityImagePath = (
  kind: IdentityImageKind,
  ownerId: string,
  imageId?: string,
) => `/api/identity-images/${kind}/${ownerId}${imageId ? `/${imageId}` : ""}`
