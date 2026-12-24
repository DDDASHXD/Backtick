"use client";

import * as React from "react";
import type { DayPickerProps } from "@daypicker/react";
import { Calendar03Icon, Clock01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { cn } from "cn";

import { Button } from "./button";
import { Calendar } from "./calendar";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

type DatePickerMode = "date" | "datetime" | "time";
type HourCycle = 12 | 24;

type DatePickerProps = {
  mode?: DatePickerMode;
  value?: Date | null;
  defaultValue?: Date;
  onValueChange?: (value: Date | undefined) => void;
  placeholder?: string;
  disabled?: boolean;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  closeOnSelect?: boolean;
  hourCycle?: HourCycle;
  minuteStep?: number;
  weekStartsOn?: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  showClear?: boolean;
  showToday?: boolean;
  id?: string;
  className?: string;
  calendarProps?: Omit<
    DayPickerProps,
    "mode" | "selected" | "onSelect" | "required"
  >;
};

const pad = (value: number) => String(value);

const hoursForCycle = (hourCycle: HourCycle) =>
  hourCycle === 12
    ? [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
    : Array.from({ length: 24 }, (_, hour) => hour);

const minutesForStep = (step: number) => {
  const safe = Math.min(30, Math.max(1, Math.round(step) || 1));
  return Array.from(
    { length: Math.ceil(60 / safe) },
    (_, index) => index * safe,
  ).filter((minute) => minute < 60);
};

const withTime = (date: Date, hours: number, minutes: number) => {
  const next = new Date(date);
  next.setHours(hours, minutes, 0, 0);
  return next;
};

const displayHour = (date: Date, hourCycle: HourCycle) => {
  const hours = date.getHours();
  if (hourCycle === 24) return hours;
  const hour = hours % 12;
  return hour === 0 ? 12 : hour;
};

const to24Hour = (hour: number, period: "AM" | "PM", hourCycle: HourCycle) => {
  if (hourCycle === 24) return hour;
  if (period === "AM") return hour === 12 ? 0 : hour;
  return hour === 12 ? 12 : hour + 12;
};

const formatPickerValue = (
  date: Date,
  mode: DatePickerMode,
  hourCycle: HourCycle,
) => {
  if (mode === "time") {
    return new Intl.DateTimeFormat(undefined, {
      hour: "numeric",
      minute: "2-digit",
      hourCycle: hourCycle === 12 ? "h12" : "h23",
    }).format(date);
  }
  if (mode === "datetime") {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
      hourCycle: hourCycle === 12 ? "h12" : "h23",
    }).format(date);
  }
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(
    date,
  );
};

const defaultPlaceholder = (mode: DatePickerMode) => {
  if (mode === "datetime") return "Pick a date and time";
  if (mode === "time") return "Pick a time";
  return "Pick a date";
};

const TimeColumn = ({
  label,
  values,
  value,
  onChange,
}: {
  label: string;
  values: number[];
  value: number;
  onChange: (value: number) => void;
}) => {
  const viewport = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const root = viewport.current;
    const selected = root?.querySelector<HTMLElement>("[data-selected=true]");
    if (!root || !selected) return;
    root.scrollTop =
      selected.offsetTop - root.clientHeight / 2 + selected.clientHeight / 2;
  }, [value]);

  return (
    <div
      ref={viewport}
      role="listbox"
      aria-label={label}
      className="h-[17.25rem] w-12 overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      <div className="flex flex-col items-center gap-0.5 py-1">
        {values.map((item) => {
          const selected = item === value;
          return (
            <button
              key={item}
              type="button"
              role="option"
              aria-selected={selected}
              data-selected={selected}
              className={cn(
                "flex size-9 items-center justify-center rounded-lg text-sm outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50",
                selected &&
                  "bg-primary text-primary-foreground hover:bg-primary",
              )}
              onClick={() => onChange(item)}
            >
              {pad(item)}
            </button>
          );
        })}
      </div>
    </div>
  );
};

const TimePicker = ({
  value,
  onValueChange,
  hourCycle = 24,
  minuteStep = 1,
  className,
}: {
  value?: Date;
  onValueChange?: (value: Date) => void;
  hourCycle?: HourCycle;
  minuteStep?: number;
  className?: string;
}) => {
  const current = value ?? new Date();
  const hours = displayHour(current, hourCycle);
  const minutes =
    minutesForStep(minuteStep).find(
      (minute) => minute === current.getMinutes(),
    ) ?? current.getMinutes();
  const period: "AM" | "PM" = current.getHours() >= 12 ? "PM" : "AM";

  const commit = (
    nextHour: number,
    nextMinute: number,
    nextPeriod: "AM" | "PM" = period,
  ) => {
    onValueChange?.(
      withTime(current, to24Hour(nextHour, nextPeriod, hourCycle), nextMinute),
    );
  };

  return (
    <div
      data-slot="time-picker"
      className={cn("flex items-stretch gap-1", className)}
    >
      <TimeColumn
        label="Hour"
        values={hoursForCycle(hourCycle)}
        value={hours}
        onChange={(hour) => commit(hour, minutes)}
      />
      <TimeColumn
        label="Minute"
        values={minutesForStep(minuteStep)}
        value={minutes}
        onChange={(minute) => commit(hours, minute)}
      />
      {hourCycle === 12 && (
        <div className="flex flex-col justify-center gap-1 ps-1">
          {(["AM", "PM"] as const).map((item) => (
            <button
              key={item}
              type="button"
              className={cn(
                "flex h-9 w-12 items-center justify-center rounded-lg text-sm outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50",
                period === item &&
                  "bg-primary text-primary-foreground hover:bg-primary",
              )}
              onClick={() => commit(hours, minutes, item)}
            >
              {item}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

const DatePickerPanel = ({
  mode = "date",
  value,
  onValueChange,
  hourCycle = 24,
  minuteStep = 1,
  weekStartsOn = 1,
  showClear = true,
  showToday = true,
  calendarProps,
  className,
}: {
  mode?: DatePickerMode;
  value?: Date;
  onValueChange?: (value: Date | undefined) => void;
  hourCycle?: HourCycle;
  minuteStep?: number;
  weekStartsOn?: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  showClear?: boolean;
  showToday?: boolean;
  calendarProps?: DatePickerProps["calendarProps"];
  className?: string;
}) => {
  const [month, setMonth] = React.useState<Date>(value ?? new Date());

  React.useEffect(() => {
    if (value) setMonth(value);
  }, [value]);

  const applyDate = (next: Date | undefined) => {
    if (!next) {
      onValueChange?.(undefined);
      return;
    }
    if (mode === "datetime") {
      const base = value ?? new Date();
      onValueChange?.(withTime(next, base.getHours(), base.getMinutes()));
      return;
    }
    onValueChange?.(withTime(next, 0, 0));
  };

  const applyTime = (next: Date) => {
    const base = value ?? new Date();
    onValueChange?.(
      mode === "time"
        ? withTime(base, next.getHours(), next.getMinutes())
        : withTime(value ?? next, next.getHours(), next.getMinutes()),
    );
  };

  return (
    <div
      data-slot="date-picker-panel"
      className={cn("flex flex-col", className)}
    >
      <div className="flex items-stretch gap-3">
        {mode !== "time" && (
          <Calendar
            mode="single"
            selected={value}
            defaultMonth={value}
            month={month}
            onMonthChange={setMonth}
            onSelect={applyDate}
            weekStartsOn={weekStartsOn}
            captionLayout="dropdown"
            navLayout="after"
            startMonth={new Date(1900, 0)}
            endMonth={new Date(2100, 11)}
            formatters={{
              formatWeekdayName: (weekday) =>
                weekday.toLocaleDateString(undefined, { weekday: "narrow" }),
            }}
            {...calendarProps}
          />
        )}
        {mode !== "date" && (
          <div
            className={cn(
              "flex items-center",
              mode === "datetime" && "border-s border-border ps-3",
            )}
          >
            <TimePicker
              value={value}
              onValueChange={applyTime}
              hourCycle={hourCycle}
              minuteStep={minuteStep}
            />
          </div>
        )}
      </div>
      {(showClear || showToday) && (
        <div className="mt-2 flex items-center justify-between px-1">
          {showClear ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-brand-accent hover:text-brand-accent"
              onClick={() => onValueChange?.(undefined)}
            >
              Clear
            </Button>
          ) : (
            <span />
          )}
          {showToday ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-brand-accent hover:text-brand-accent"
              onClick={() => {
                const now = new Date();
                setMonth(now);
                onValueChange?.(mode === "date" ? withTime(now, 0, 0) : now);
              }}
            >
              Today
            </Button>
          ) : null}
        </div>
      )}
    </div>
  );
};

const DatePicker = (props: DatePickerProps) => {
  const {
    mode = "date",
    value,
    defaultValue,
    onValueChange,
    placeholder,
    disabled,
    open,
    defaultOpen,
    onOpenChange,
    closeOnSelect,
    hourCycle = 24,
    minuteStep = 1,
    weekStartsOn = 1,
    showClear = true,
    showToday = true,
    id,
    className,
    calendarProps,
  } = props;
  const isValueControlled = "value" in props;
  const [internalValue, setInternalValue] = React.useState<Date | undefined>(
    defaultValue,
  );
  const selected = isValueControlled ? (value ?? undefined) : internalValue;
  const isOpenControlled = "open" in props;
  const [internalOpen, setInternalOpen] = React.useState(defaultOpen ?? false);
  const currentOpen = isOpenControlled ? open : internalOpen;
  const shouldCloseOnSelect = closeOnSelect ?? mode === "date";

  const setSelected = (next: Date | undefined) => {
    if (!isValueControlled) setInternalValue(next);
    onValueChange?.(next);
  };

  const setOpen = (next: boolean) => {
    if (!isOpenControlled) setInternalOpen(next);
    onOpenChange?.(next);
  };

  return (
    <Popover open={currentOpen} onOpenChange={setOpen}>
      <PopoverTrigger
        id={id}
        disabled={disabled}
        render={
          <Button
            variant="outline"
            className={cn(
              "w-full min-w-56 justify-start font-normal",
              !selected && "text-muted-foreground",
              className,
            )}
          />
        }
      >
        <HugeiconsIcon
          icon={mode === "time" ? Clock01Icon : Calendar03Icon}
          aria-hidden="true"
        />
        {selected
          ? formatPickerValue(selected, mode, hourCycle)
          : (placeholder ?? defaultPlaceholder(mode))}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto gap-0 p-3">
        <DatePickerPanel
          mode={mode}
          value={selected}
          hourCycle={hourCycle}
          minuteStep={minuteStep}
          weekStartsOn={weekStartsOn}
          showClear={showClear}
          showToday={showToday}
          calendarProps={calendarProps}
          onValueChange={(next) => {
            setSelected(next);
            if (next && shouldCloseOnSelect) setOpen(false);
            if (!next) setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
};

export { DatePicker, DatePickerPanel, TimePicker, formatPickerValue };
export type { DatePickerMode, DatePickerProps, HourCycle };
