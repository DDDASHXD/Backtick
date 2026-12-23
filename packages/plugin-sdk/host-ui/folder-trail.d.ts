import * as React from "react";
import type { FolderRecord } from "@backticknotes/plugin-sdk";
export declare const EditableNoteTitle: ({ value, placeholder, onChange, }: {
    value: string;
    placeholder: string;
    onChange: (value: string) => void;
}) => React.JSX.Element;
export declare const FolderTrail: ({ workspace, folders, folderId, quickNote, leaf, title, titlePlaceholder, onTitleChange, variant, sharedAccessKey, }: {
    workspace: {
        slug: string;
        name: string;
    };
    folders: FolderRecord[];
    folderId: string | null;
    quickNote?: boolean;
    leaf?: string;
    title?: string;
    titlePlaceholder?: string;
    onTitleChange?: (value: string) => void;
    variant?: "default" | "editor";
    sharedAccessKey?: string;
}) => React.JSX.Element | null;
