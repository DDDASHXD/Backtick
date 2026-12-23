export const mobileActionLabels = {
  home: "Home",
  newQuickNote: "New quick note",
  search: "Search",
  quickNotes: "Quick notes",
  bookmarks: "Bookmarks",
  activity: "Activity",
  untagged: "Untagged",
  trash: "Trash",
  notifications: "Notifications",
  settings: "Settings",
}

export type MobileAction = keyof typeof mobileActionLabels
export type MobileActions = readonly [MobileAction, MobileAction, MobileAction]

export const isMobileActions = (value: unknown): value is MobileActions =>
  Array.isArray(value) &&
  value.length === 3 &&
  new Set(value).size === 3 &&
  value.every(
    (item) =>
      typeof item === "string" && Object.hasOwn(mobileActionLabels, item)
  )

// Store right-handed order so changing hands never rewrites the user's choices.
export function orderedMobileActions({
  mobileActions: actions,
  mobileNavigation,
}: {
  mobileActions: MobileActions
  mobileNavigation: "left" | "right"
}): MobileActions {
  return mobileNavigation === "left"
    ? [actions[2], actions[1], actions[0]]
    : actions
}

export function replaceMobileAction(
  actions: MobileActions,
  current: MobileAction,
  next: MobileAction
): MobileActions {
  const update = (action: MobileAction) =>
    action === current ? next : action === next ? current : action
  return [update(actions[0]), update(actions[1]), update(actions[2])]
}
