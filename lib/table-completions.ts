import { fieldCompletions, type FieldOption } from "./markdown-field";
import { mentionQuery } from "./mentions";
import type { Person } from "./todos";

export function tableCompletions(prefix: string, people: readonly Person[]) {
  if (prefix.startsWith("=")) return;
  const result = fieldCompletions(prefix, true);
  if (result) return result;
  const options: FieldOption[] = [];
  const query = mentionQuery(prefix);
  if (query === undefined) return;
  const needle = query.trim().toLowerCase();
  for (const person of people) {
    if (
      person.name.toLowerCase().includes(needle) ||
      person.email.toLowerCase().includes(needle)
    )
      options.push({
        label: person.name,
        detail: person.email,
        insert: "@(" + person.email + ")",
      });
  }
  if (options.length)
    return { from: prefix.length - query.length - 1, options };
}
