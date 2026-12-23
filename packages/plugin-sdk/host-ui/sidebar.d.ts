import * as React from "react";
export declare const navigationRow = "group flex items-center gap-2.5 rounded-full py-2 text-[13px] leading-4 text-muted-foreground outline-none transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:ring-inset aria-[current=page]:bg-sidebar-accent aria-[current=page]:font-medium aria-[current=page]:text-sidebar-accent-foreground md:min-h-9";
export declare const navigationIcon = "size-4 shrink-0 group-aria-[current=page]:text-sidebar-active-icon";
export declare function Sidebar({ label, children, header, footer, }: {
    label: string;
    children: React.ReactNode;
    header?: React.ReactNode;
    footer?: React.ReactNode;
}): React.JSX.Element;
export declare function SidebarItem({ active, label, icon, count, onClick, }: {
    active?: boolean;
    label: string;
    icon?: React.ReactNode;
    count?: number;
    onClick: () => void;
}): React.JSX.Element;
