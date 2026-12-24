import * as React from "react";
import { type DayPickerProps, type DropdownProps } from "@daypicker/react";
declare const CalendarDropdown: (props: DropdownProps) => React.JSX.Element;
type CalendarProps = DayPickerProps;
declare const Calendar: ({ className, classNames, fixedWeeks, showOutsideDays, components: userComponents, formatters: userFormatters, mode, ...props }: CalendarProps) => React.JSX.Element;
export { Calendar, CalendarDropdown };
export type { CalendarProps };
export type { DateRange } from "@daypicker/react";
