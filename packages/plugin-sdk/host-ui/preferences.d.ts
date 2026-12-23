import * as React from "react";
export type PreferenceFeedback = {
    message: string;
    error?: boolean;
};
export declare const PreferenceFooter: ({ pending, dirty, feedback, label, }: {
    pending: boolean;
    dirty: boolean;
    feedback?: PreferenceFeedback;
    label?: string;
}) => React.JSX.Element;
export declare const PreferenceOptions: <T extends string | number>({ label, options, value, onChange, disabled, renderPreview, }: {
    label: string;
    options: readonly T[];
    value: T;
    onChange: (value: T) => void;
    disabled: boolean;
    renderPreview: (value: T) => {
        label: string;
        preview: React.ReactNode;
    };
}) => React.JSX.Element;
