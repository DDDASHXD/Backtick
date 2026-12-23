import * as React from "react";
export declare function Toolbar({ label, children, className, }: {
    label: string;
    children: React.ReactNode;
    className?: string;
}): React.JSX.Element;
export declare function ToolbarGroup({ children }: {
    children: React.ReactNode;
}): React.JSX.Element;
export declare function ToolbarButton({ label, ...props }: {
    label: string;
    children: React.ReactNode;
    disabled?: boolean;
    onMouseDown?: React.MouseEventHandler<HTMLButtonElement>;
    onClick: () => void;
}): React.JSX.Element;
