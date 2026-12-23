import * as React from "react";
import type { NoteRecord, FolderRecord, WorkspaceSummary, PublicUser } from "@backticknotes/plugin-sdk";
import type { DocumentCard } from "./ui.js";
import type { PersonPicker } from "./person-picker.js";
export declare const ItemSharing: React.ComponentType<{
    id: string;
    kind: "note" | "folder";
    replaceLegacy?: () => Promise<void>;
}>;
export declare const WorkspaceInviteRecipient: React.ComponentType<Omit<React.ComponentProps<typeof PersonPicker>, "searchUsers">>;
export declare const NoteCard: React.ComponentType<Omit<React.ComponentProps<typeof DocumentCard>, "children" | "note"> & {
    note: NoteRecord;
}>;
export declare const FolderBrowser: React.ComponentType<{
    workspace: WorkspaceSummary;
    userId: string;
    folders: FolderRecord[];
    notes: NoteRecord[];
    bookmarks: string[];
    folderId: string | null;
    view: string;
    tag?: string;
}>;
export declare const WorkspaceSidebar: React.ComponentType<{
    id: string;
    collapsed: boolean;
    desktop: boolean;
    user: PublicUser;
    workspaces: WorkspaceSummary[];
    activeSlug: string;
    folders: FolderRecord[];
    notes: NoteRecord[];
    unreadNotifications: number;
    onNavigate?: () => void;
}>;
export declare const MarkdownView: React.ComponentType<{
    content: string;
    className?: string;
    hideFrontmatter?: boolean;
    headingAnchors?: boolean;
    internalSource?: string;
    shareContext?: string;
}>;
export declare const MarkdownField: React.ComponentType<Pick<React.ComponentProps<"textarea">, "id" | "name" | "value" | "defaultValue" | "placeholder" | "className" | "rows" | "disabled" | "required" | "maxLength"> & {
    singleLine?: boolean;
    onValueChange?: (value: string) => void;
}>;
export declare const WorkspacePicker: React.ComponentType<{
    workspaces: WorkspaceSummary[];
    activeSlug: string;
    compact?: boolean;
    onNavigate?: () => void;
}>;
export declare const NewWorkspaceDialog: React.ComponentType<{
    open: boolean;
    onOpenChange: (open: boolean) => void;
}>;
export declare const NewMenu: React.ComponentType<{
    className?: string;
    size?: "sm" | "default";
}>;
export declare const CommandPaletteButton: React.ComponentType<{
    className?: string;
    compact?: boolean;
}>;
export declare const QuickNoteButton: React.ComponentType<{
    className?: string;
    compact?: boolean;
}>;
export declare const NoteFormatToolbar: React.ComponentType<{
    className?: string;
    restoreFocus?: () => HTMLElement | true | null | undefined;
}>;
export declare const NoteAuthorDialog: React.ComponentType<React.ComponentProps<typeof import("./note-author-dialogs.js").NoteAuthorDialog>>;
export declare const NoteEditor: React.ComponentType<Pick<NoteRecord, "shareSlug" | "shareView" | "readPermission" | "writePermission" | "commentsEnabled" | "published" | "publicationSlug" | "publicationDescription" | "publicationCover" | "publicationTopics" | "folderId"> & Partial<Pick<NoteRecord, "publicationCommentsEnabled" | "publicationTitle" | "publicationIndexable" | "publicationShowAuthor" | "publicationShowTopics" | "publicationCommentAudience" | "gitSync">> & {
    noteId: string;
    initialTitle: string;
    initialAutoTitle: boolean;
    initialContent: string;
    initialCustomCss?: string;
    initialTags: string[];
    availableTags?: string[];
    initialRevision: number;
    authorName?: string;
    publicPath?: string | null;
    shareContext?: string;
    uploadOrigin?: string;
    imageUploadLimitMb: number;
    folders: FolderRecord[];
    quickNote?: boolean;
    initialAuthorTab?: "share" | "publish";
    canManage: boolean;
    people?: {
        id: string;
        name: string;
        email: string;
    }[];
    workspace?: {
        slug: string;
        name: string;
    };
    sharedAccessKey?: string;
}>;
