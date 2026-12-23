import * as React from "react";
export declare const SettingsPage: ({ title, description, children, }: {
    title: string;
    description: string;
    children: React.ReactNode;
}) => React.JSX.Element;
export declare const SettingsGroup: ({ title, description, descriptionId, footer, footerClassName, children, }: {
    title: string;
    description?: React.ReactNode;
    descriptionId?: string;
    footer?: React.ReactNode;
    footerClassName?: string;
    children: React.ReactNode;
}) => React.JSX.Element;
export declare const SettingsRow: ({ title, description, descriptionId, htmlFor, children, }: {
    title: string;
    description?: React.ReactNode;
    descriptionId?: string;
    htmlFor?: string;
    children: React.ReactNode;
}) => React.JSX.Element;
export declare const SettingsSwitch: ({ title, description, checked, disabled, onCheckedChange, id: idProp, }: {
    title: string;
    description?: React.ReactNode;
    checked: boolean;
    disabled?: boolean;
    onCheckedChange: (checked: boolean) => void;
    id?: string;
}) => React.JSX.Element;
