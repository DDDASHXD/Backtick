import * as React from "react";
import type { FolderRecord } from "@backticknotes/plugin-sdk";
export type NoteLocation = {
    folderId: string | null;
    quick: boolean;
};
export declare const MoveNoteDialog: ({ open, title, folders, current, onOpenChange, onPick, }: {
    open: boolean;
    title?: string;
    folders: FolderRecord[];
    current: NoteLocation;
    onOpenChange: (open: boolean) => void;
    onPick: (location: NoteLocation) => void;
}) => React.JSX.Element;
