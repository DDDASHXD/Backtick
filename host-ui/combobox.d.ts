import { Combobox as ComboboxPrimitive } from "@base-ui/react/combobox";
declare const Combobox: typeof ComboboxPrimitive.Root;
declare const ComboboxInput: ({ clearable, className, ...props }: ComboboxPrimitive.Input.Props & {
    clearable?: boolean;
}) => import("react").JSX.Element;
declare const ComboboxContent: ({ anchor, className, ...props }: ComboboxPrimitive.Popup.Props & Pick<ComboboxPrimitive.Positioner.Props, "anchor">) => import("react").JSX.Element;
declare const ComboboxList: ({ className, ...props }: ComboboxPrimitive.List.Props) => import("react").JSX.Element;
declare const ComboboxItem: ({ className, children, ...props }: ComboboxPrimitive.Item.Props) => import("react").JSX.Element;
declare const ComboboxEmpty: import("react").ForwardRefExoticComponent<Omit<import("@base-ui/react").AutocompleteEmptyProps, "ref"> & import("react").RefAttributes<HTMLDivElement>>;
export { Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList, };
