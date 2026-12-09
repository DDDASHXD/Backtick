export type IdentityImageKind = "account" | "workspace"

export const isIdentityImageKind = (kind: string): kind is IdentityImageKind =>
  kind === "account" || kind === "workspace"

export const identityImagePath = (
  kind: IdentityImageKind,
  ownerId: string,
  imageId?: string,
) => `/api/identity-images/${kind}/${ownerId}${imageId ? `/${imageId}` : ""}`
