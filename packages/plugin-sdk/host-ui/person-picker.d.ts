import * as React from "react";
export type PersonMatch = {
    id: string;
    name: string;
    email: string;
};
export type InviteRecipient = {
    text: string;
    person: PersonMatch | null;
};
export declare const emptyInviteRecipient: InviteRecipient;
export declare const PersonPicker: ({ searchUsers, id, label, descriptionId, slug, value, onChange, open, onOpenChange, disabled, alreadyMember, }: {
    searchUsers: (slug: string | null, query: string) => Promise<PersonMatch[]>;
    id: string;
    label?: string;
    descriptionId?: string;
    slug: string | null;
    value: InviteRecipient;
    onChange: React.Dispatch<React.SetStateAction<InviteRecipient>>;
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
    disabled: boolean;
    alreadyMember?: boolean;
}) => React.JSX.Element;
