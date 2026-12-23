import * as React from "react";
type Surface = {
    workspace?: boolean;
    children: React.ReactNode;
};
export declare function DocumentFrame({ workspace: inWorkspaceHeader, children, }: Surface): React.JSX.Element;
export declare function DocumentTopBar({ workspace: inWorkspaceHeader, leading, children, }: Surface & {
    leading: React.ReactNode;
}): React.JSX.Element;
export declare function DocumentBody({ workspace: inWorkspaceHeader, editing, status, children, }: Surface & {
    editing?: boolean;
    status?: React.ReactNode;
}): React.JSX.Element;
export declare function ShareButton({ workspace: inWorkspaceHeader, onClick, }: {
    workspace?: boolean;
    onClick: () => void;
}): React.JSX.Element;
export declare function ViewSwitcher({ workspace: inWorkspaceHeader, value, options, onChange, label, }: {
    workspace?: boolean;
    value: string;
    options: {
        value: string;
        label: string;
        icon: React.ReactNode;
    }[];
    onChange: (value: string) => void;
    label?: string;
}): React.JSX.Element;
export {};
