import * as React from "react";
import { type WorkspaceNotePreferences } from "./workspace-notes.js";
export declare const WorkspaceViewOptions: ({ preferences, onChange, }: {
    preferences: WorkspaceNotePreferences;
    onChange: (changes: Partial<WorkspaceNotePreferences>) => void;
}) => React.JSX.Element;
