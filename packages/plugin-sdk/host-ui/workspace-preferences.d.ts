export declare const groupingOptions: readonly [readonly ["none", "None"], readonly ["first-tag", "First tag"], readonly ["all-tags", "All tags"]];
export declare const groupOrderOptions: readonly [readonly ["recent", "Recently used"], readonly ["name", "Tag name"]];
export declare const noteSortOptions: readonly [readonly ["updated", "Last updated"], readonly ["created", "Date created"], readonly ["title", "Title"]];
export type SortDirection = "asc" | "desc";
export type WorkspaceNotePreferences = {
    layout: "grid" | "list";
    grouping: (typeof groupingOptions)[number][0];
    groupOrder: (typeof groupOrderOptions)[number][0];
    groupDirection: SortDirection;
    sortBy: (typeof noteSortOptions)[number][0];
    sortDirection: SortDirection;
};
export declare const defaultNotePreferences: WorkspaceNotePreferences;
