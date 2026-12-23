import * as React from "react";
export declare const AccessSelect: ({ label, write, disabled, className, onChange, }: {
    label: string;
    write: boolean;
    disabled?: boolean;
    className?: string;
    onChange: (write: boolean) => void;
}) => React.JSX.Element;
export type ShareChange = {
    recipient: string | null;
    access: "read" | "write" | "remove";
    rotate?: boolean;
};
export type ShareState = {
    people: {
        id: string;
        name: string;
        email: string;
        write: boolean;
    }[];
    link: {
        path: string;
        write: boolean;
    } | null;
};
export declare function SharePanel({ state, change, recipientId, renderRecipient, pending, replaceLegacy, }: {
    state: ShareState;
    change: (input: ShareChange) => void;
    recipientId?: string;
    renderRecipient: (id: string) => React.ReactNode;
    pending?: boolean;
    replaceLegacy?: boolean;
}): React.JSX.Element;
export declare function Modal({ open, onOpenChange, title, description, children, }: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    title: React.ReactNode;
    description?: React.ReactNode;
    children: React.ReactNode;
}): React.JSX.Element;
export declare function ShareDialog({ kind, title, description, ...props }: React.ComponentProps<typeof Modal> & {
    kind?: "folder" | "note";
}): React.JSX.Element;
