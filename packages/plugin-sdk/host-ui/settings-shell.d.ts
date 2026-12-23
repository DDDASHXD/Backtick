import type { IconSvgElement } from "@hugeicons/react";
import type * as React from "react";
export type SettingsSection = {
    href: string;
    label: string;
    icon: IconSvgElement;
};
export declare function SettingsShell({ title, sections, preferences, administration, pathname, onNavigate, children, }: {
    title: string;
    sections: SettingsSection[];
    preferences?: SettingsSection[];
    administration?: SettingsSection[];
    pathname: string;
    onNavigate: (href: string) => void;
    children: React.ReactNode;
}): React.JSX.Element;
