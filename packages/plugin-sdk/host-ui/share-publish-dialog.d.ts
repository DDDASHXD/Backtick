import * as React from "react";
export declare function SharePublishDialog({ title, tab, onTabChange, close, share, publish, busy, }: {
    title: string;
    tab: "share" | "publish";
    onTabChange: (value: "share" | "publish") => void;
    close: () => void;
    share: React.ReactNode;
    publish: React.ReactNode;
    busy?: boolean;
}): React.JSX.Element;
