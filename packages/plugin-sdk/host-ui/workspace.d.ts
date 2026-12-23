import * as React from "react";
import { type MenuAction } from "./action-context-menu.js";
import type { NoteRecord } from "@backticknotes/plugin-sdk";
export declare function WorkspacePage({ title, trail, actions, children, }: {
    title: string;
    trail?: React.ReactNode;
    actions?: React.ReactNode;
    children: React.ReactNode;
}): React.JSX.Element;
export declare function WorkspaceHeader({ children }: {
    children: React.ReactNode;
}): React.JSX.Element;
export declare function WorkspaceToolbar({ children }: {
    children: React.ReactNode;
}): React.JSX.Element;
export declare function EmptyState({ children }: {
    children: React.ReactNode;
}): React.JSX.Element;
export declare const SectionHeading: ({ icon, label, count, createLabel, onCreate, }: {
    icon?: React.ReactNode;
    label: string;
    count: number;
    createLabel?: string;
    onCreate?: () => unknown;
}) => React.JSX.Element;
export declare const CardMenu: ({ title, actions, }: {
    title: string;
    actions: MenuAction[];
}) => React.JSX.Element;
export declare const FolderCard: ({ href, title, meta, site, onManageSite, menuActions, }: {
    href?: string;
    title: string;
    meta: string;
    site: boolean;
    onManageSite?: () => void;
    menuActions: MenuAction[];
}) => React.JSX.Element;
export declare const DocumentCard: ({ children, note, href, bookmarked, isList, showCreated, menuActions, }: {
    children?: React.ReactNode;
    note: Pick<NoteRecord, "id" | "title" | "tags" | "createdAt" | "updatedAt" | "published">;
    href?: string;
    bookmarked: boolean;
    isList: boolean;
    showCreated: boolean;
    menuActions: MenuAction[];
}) => React.JSX.Element;
export declare function TagList({ tags: values }: {
    tags: string[];
}): React.JSX.Element | null;
