import type { NoteRecord } from "@backticknotes/plugin-sdk";
import type { TagKey, TagMatch, TagOption } from "./ui.js";
import type { WorkspaceNotePreferences } from "./ui.js";
export { defaultNotePreferences, groupOrderOptions, groupingOptions, noteSortOptions, type SortDirection, type WorkspaceNotePreferences, } from "./ui.js";
export { tagLabel, type TagKey, type TagMatch, type TagOption, } from "./ui.js";
type BrowserNote = Pick<NoteRecord, "id" | "tags" | "title" | "createdAt" | "updatedAt">;
export declare const sidebarTagPageSize = 5;
export declare const sortSidebarTags: (tags: Iterable<readonly [string, number]>) => (readonly [string, number])[];
export declare const tagsForNotes: (notes: BrowserNote[], include?: TagKey[]) => TagOption[];
export declare const filterWorkspaceNotes: <T extends BrowserNote>(notes: T[], selected: TagKey[], match: TagMatch) => T[];
type NoteGroup<T> = {
    key: string;
    tag: TagKey;
    latest: string;
    notes: T[];
};
export declare const groupWorkspaceNotes: <T extends BrowserNote>(notes: T[], { grouping, groupOrder, groupDirection, sortBy, sortDirection }: WorkspaceNotePreferences) => NoteGroup<T>[];
