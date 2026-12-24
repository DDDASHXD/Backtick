"use client";

import * as React from "react";
import {
  type DateLib,
  DayPicker,
  type DayPickerProps,
  type DropdownProps,
} from "@daypicker/react";
import {
  ArrowDown01Icon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  ArrowUp01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { cn } from "cn";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./select";

const buttonClassNames =
  "relative flex size-(--cell-size) items-center justify-center rounded-lg text-base text-foreground not-in-data-selected:hover:bg-accent disabled:pointer-events-none disabled:opacity-64 sm:text-sm [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='opacity-'])]:opacity-80 [&_svg:not([class*='size-'])]:size-4.5 sm:[&_svg:not([class*='size-'])]:size-4";

type CalendarClassNames = NonNullable<DayPickerProps["classNames"]>;
type CalendarFormatters = NonNullable<DayPickerProps["formatters"]>;
type CalendarComponents = NonNullable<DayPickerProps["components"]>;

const withoutUndefined = <T extends Record<string, unknown>>(
  value: T | undefined,
): Partial<T> =>
  Object.fromEntries(
    Object.entries(value ?? {}).filter(([, entry]) => entry !== undefined),
  ) as Partial<T>;

const isMonthDropdown = (
  options: DropdownProps["options"],
  ariaLabel: string | undefined,
) =>
  ariaLabel === "Choose the Month" ||
  Boolean(
    options?.length &&
      options.every((option) => option.value >= 0 && option.value <= 11),
  );

const shortMonthLabel = (month: number) => {
  const date = new Date(2000, month, 1);
  const short = date.toLocaleDateString(undefined, { month: "short" });
  const long = date.toLocaleDateString(undefined, { month: "long" });
  if (short === long || short.endsWith(".")) return short;
  return `${short}.`;
};

const CalendarDropdown = (props: DropdownProps) => {
  const { options, value, onChange, disabled, "aria-label": ariaLabel } = props;
  const items =
    options?.map((option) => ({
      disabled: option.disabled,
      label: option.label,
      value: option.value.toString(),
    })) ?? [];
  const monthDropdown = isMonthDropdown(options, ariaLabel);
  const selectedValue = value?.toString();
  const triggerLabel =
    monthDropdown && selectedValue != null
      ? shortMonthLabel(Number(selectedValue))
      : items.find((item) => item.value === selectedValue)?.label;

  return (
    <Select
      aria-label={ariaLabel}
      disabled={disabled}
      items={items}
      value={selectedValue}
      onValueChange={(next) => {
        if (onChange && next != null) {
          onChange({
            target: { value: String(next) },
          } as React.ChangeEvent<HTMLSelectElement>);
        }
      }}
    >
      <SelectTrigger size="sm" className="min-w-0">
        <SelectValue>{triggerLabel}</SelectValue>
      </SelectTrigger>
      <SelectContent align="start" alignItemWithTrigger={false}>
        {items.map((item) => (
          <SelectItem
            disabled={item.disabled}
            key={item.value}
            value={item.value}
          >
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
};

const CalendarChevron = ({
  className,
  orientation,
}: {
  className?: string;
  orientation?: "left" | "right" | "up" | "down";
}) => {
  const icon =
    orientation === "left"
      ? ArrowLeft01Icon
      : orientation === "right"
        ? ArrowRight01Icon
        : orientation === "up"
          ? ArrowUp01Icon
          : ArrowDown01Icon;
  return (
    <HugeiconsIcon
      icon={icon}
      className={cn(
        className,
        orientation === "left" || orientation === "right"
          ? "rtl:rotate-180"
          : undefined,
      )}
      aria-hidden="true"
    />
  );
};

type CalendarProps = DayPickerProps;

const Calendar = ({
  className,
  classNames,
  fixedWeeks = true,
  showOutsideDays = true,
  components: userComponents,
  formatters: userFormatters,
  mode = "single",
  ...props
}: CalendarProps) => {
  const defaultClassNames = {
    button_next: buttonClassNames,
    button_previous: buttonClassNames,
    caption_label:
      "flex h-full items-center gap-2 text-base font-medium sm:text-sm",
    day: "size-(--cell-size) py-px text-sm",
    day_button: cn(
      buttonClassNames,
      "outline-none in-data-disabled:pointer-events-none in-data-disabled:text-muted-foreground/72 in-data-disabled:line-through in-data-outside:text-muted-foreground/72 in-data-selected:bg-primary in-data-selected:text-primary-foreground in-data-selected:in-data-outside:text-primary-foreground in-[.range-end:not(.range-start)]:rounded-s-none in-[.range-middle]:rounded-none in-[.range-middle]:in-data-selected:bg-accent in-[.range-middle]:in-data-selected:text-foreground in-[.range-start:not(.range-end)]:rounded-e-none in-[[data-selected]:not(.range-middle)]:transition-[border-radius,box-shadow] focus-visible:z-1 focus-visible:ring-[3px] focus-visible:ring-ring/50",
    ),
    dropdown: "absolute inset-0 bg-popover opacity-0",
    dropdown_root:
      "relative h-9 rounded-lg border border-input px-[calc(--spacing(3)-1px)] shadow-xs/5 has-focus:border-ring has-focus:ring-[3px] has-focus:ring-ring/50 sm:h-8 [&_svg]:pointer-events-none [&_svg]:-me-1 [&_svg:not([class*='opacity-'])]:opacity-80 [&_svg:not([class*='size-'])]:size-4.5 sm:[&_svg:not([class*='size-'])]:size-4",
    dropdowns:
      "flex h-(--cell-size) w-full items-center justify-center gap-1.5 text-base sm:text-sm *:[span]:font-medium",
    hidden: "invisible",
    month: "w-full",
    month_caption:
      "relative z-2 mx-(--cell-size) mb-1 flex h-(--cell-size) items-center justify-center px-1",
    months: "relative flex flex-col gap-2 sm:flex-row",
    nav: "absolute top-0 z-1 flex w-full justify-between",
    outside:
      "text-muted-foreground data-selected:bg-accent/50 data-selected:text-muted-foreground",
    range_end: "range-end",
    range_middle: "range-middle",
    range_start: "range-start",
    today:
      "*:after:pointer-events-none *:after:absolute *:after:bottom-1 *:after:start-1/2 *:after:z-1 *:after:size-[3px] *:after:-translate-x-1/2 *:after:rounded-full *:after:bg-primary [&[data-disabled]>*]:after:bg-foreground/30 [&[data-selected]:not(.range-middle)>*]:after:bg-background",
    week_number:
      "size-(--cell-size) p-0 text-xs font-medium text-muted-foreground/72",
    weekday:
      "size-(--cell-size) p-0 text-xs font-medium text-muted-foreground/72",
  };

  const mergedClassNames = Object.keys(defaultClassNames).reduce(
    (acc, key) => {
      const userClass = classNames?.[key as keyof typeof classNames];
      const baseClass =
        defaultClassNames[key as keyof typeof defaultClassNames];
      acc[key as keyof typeof defaultClassNames] = userClass
        ? cn(baseClass, userClass)
        : baseClass;
      return acc;
    },
    withoutUndefined(classNames) as CalendarClassNames,
  );

  const defaultComponents = {
    Chevron: CalendarChevron,
    Dropdown: CalendarDropdown,
  };

  const mergedComponents = {
    ...defaultComponents,
    ...userComponents,
  } as CalendarComponents;

  const dayPickerProps = {
    className: cn(
      "w-fit [--cell-size:--spacing(10)] sm:[--cell-size:--spacing(9)]",
      className,
    ),
    classNames: mergedClassNames,
    components: mergedComponents,
    "data-slot": "calendar",
    fixedWeeks,
    formatters: {
      formatMonthDropdown: (month: Date, dateLib: DateLib) =>
        dateLib.format(month, "LLLL"),
      ...withoutUndefined(userFormatters),
    } as CalendarFormatters,
    mode,
    showOutsideDays,
    ...props,
  };

  return <DayPicker {...(dayPickerProps as DayPickerProps)} />;
};

export { Calendar, CalendarDropdown };
export type { CalendarProps };
export type { DateRange } from "@daypicker/react";
