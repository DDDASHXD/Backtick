import * as React from "react";
export type AddressType = "share" | "publication";
type Result = "available" | "taken" | "unknown";
export declare const useAuthorOrigin: () => string;
export declare const suggestedNoteSlug: (title: string) => string;
export declare const normalizeAddress: (value: string) => string;
export declare const useNoteAddressStatus: (noteId: string, type: AddressType, slug: string, active: boolean) => "idle" | Result | "invalid" | "checking";
export declare const useAddressStatus: (url: string, slug: string, active: boolean) => "idle" | Result | "invalid" | "checking";
declare const statusMessage: {
    idle: string;
    invalid: string;
    checking: string;
    available: string;
    taken: string;
    unknown: string;
};
export declare const NoteAddressField: ({ id, title, value, onChange, prefix, status, label, placeholder, suggestionLabel, }: {
    id: string;
    title: string;
    value: string;
    onChange: (value: string) => void;
    prefix: string;
    status: keyof typeof statusMessage;
    label?: string;
    placeholder?: string;
    suggestionLabel?: string;
}) => React.JSX.Element;
export {};
