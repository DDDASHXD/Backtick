import { HugeiconsIcon } from "@hugeicons/react";
import * as React from "react";
export type MenuAction = {
    label: string;
    icon?: React.ComponentProps<typeof HugeiconsIcon>["icon"];
    disabled?: boolean;
    destructive?: boolean;
    separatorBefore?: boolean;
} & ({
    submenu: MenuAction[];
    href?: never;
    onSelect?: never;
} | {
    href: string;
    newTab?: boolean;
    onSelect?: () => void;
} | {
    href?: never;
    newTab?: never;
    onSelect: () => void;
});
export declare const copyAction: (label: string, value: () => string) => MenuAction;
export declare const linkActions: (href: string, onNavigate?: () => void) => MenuAction[];
export declare const ActionMenuItems: ({ actions }: {
    actions: MenuAction[];
}) => React.JSX.Element[];
export declare const ActionContextMenu: ({ actions, trigger, children, }: {
    actions: MenuAction[];
    trigger: React.ReactElement;
    children?: React.ReactNode;
}) => React.JSX.Element;
