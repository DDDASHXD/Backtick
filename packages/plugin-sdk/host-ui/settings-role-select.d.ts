import type * as React from "react";
import { Select } from "./select.js";
import type { AppRole } from "@backticknotes/plugin-sdk";
export declare const SettingsRoleSelect: ({ id, label, className, ...props }: Pick<React.ComponentProps<typeof Select<AppRole>>, "name" | "value" | "disabled" | "onValueChange"> & {
    id?: string;
    label?: string;
    className?: string;
}) => React.JSX.Element;
