"use client";

import * as React from "react";
import { fieldCompletions } from "@/lib/markdown-field";
import { MarkdownMenu, nextIndex } from "./markdown-menu";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";

type Field = HTMLInputElement | HTMLTextAreaElement;
type Menu<Args extends unknown[]> = NonNullable<
  ReturnType<typeof fieldCompletions>
> & {
  input: Field;
  args: Args;
  to: number;
  index: number;
};

type Props = {
  singleLine?: boolean;
  onValueChange?: (text: string) => void;
} & Pick<
  React.ComponentProps<"textarea">,
  | "name"
  | "id"
  | "className"
  | "placeholder"
  | "required"
  | "disabled"
  | "maxLength"
  | "value"
  | "defaultValue"
  | "rows"
>;

export function useFieldMenu<Args extends unknown[]>(
  change?: (text: string, ...args: Args) => void,
) {
  const [menu, set] = React.useState<Menu<Args> | null>(null);
  function update(
    input: Field,
    to: number,
    result: ReturnType<typeof fieldCompletions>,
    ...args: Args
  ) {
    set(result ? { ...result, input, to, index: 0, args } : null);
  }
  function close() {
    set(null);
  }
  function pick(index: number) {
    if (!menu) return;
    const { input, from, to, options } = menu;
    const { insert, start = insert.length, end = start } = options[index];
    close();
    if (
      input.disabled ||
      input.selectionStart !== to ||
      (input.maxLength >= 0 &&
        input.value.length + insert.length - (to - from) > input.maxLength)
    )
      return;
    input.setRangeText(insert, from, to, "end");
    input.setSelectionRange(from + start, from + end);
    change?.(input.value, ...menu.args);
  }
  function keydown(event: React.KeyboardEvent<Field>) {
    if (
      !menu ||
      event.currentTarget !== menu.input ||
      event.nativeEvent.isComposing
    )
      return false;
    const { key } = event;
    if (key === "Enter" || key === "Tab") pick(menu.index);
    else if (key === "ArrowDown" || key === "ArrowUp")
      set({ ...menu, index: nextIndex(menu.index, menu.options.length, key) });
    else if (key === "Escape") close();
    else {
      if (key.startsWith("Arrow") || key === "Home" || key === "End") close();
      return false;
    }
    event.preventDefault();
    event.stopPropagation();
    return true;
  }

  return {
    update,
    close,
    keydown,
    popup: menu && (
      <MarkdownMenu
        menu={{ ...menu, anchor: menu.input, pick }}
        close={close}
      />
    ),
  };
}

export function MarkdownField({ singleLine, onValueChange, ...props }: Props) {
  const { update, close, keydown, popup } = useFieldMenu<[]>(onValueChange);
  function onChange(event: React.ChangeEvent<Field>) {
    const input = event.currentTarget;
    onValueChange?.(input.value);
    const to = input.selectionStart;
    if (to === null || to !== input.selectionEnd) return close();
    const result = fieldCompletions(input.value.slice(0, to), singleLine);
    update(input, to, result);
  }
  const field = {
    ...props,
    onChange,
    onKeyDown: keydown,
    onBlur: close,
    onPointerDown: close,
  };
  return (
    <>
      {singleLine ? <Input {...field} /> : <Textarea {...field} />}
      {popup}
    </>
  );
}
