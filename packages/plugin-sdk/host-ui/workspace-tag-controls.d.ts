import type { NoteRecord } from "@backticknotes/plugin-sdk";
export { NoteTags, TagCheckbox, TagEditor, WorkspaceTagFilter, } from "./ui.js";
export declare const WorkspaceNoteTagEditor: ({ note, tags, onClose, }: {
    note: Pick<NoteRecord, "id" | "revision" | "tags" | "title">;
    tags: string[];
    onClose: () => void;
}) => import("react").JSX.Element;
