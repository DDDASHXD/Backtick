import { slashMenuCompletions } from "./markdown-slash-menu";
import { emojiMenuCompletions } from "./markdown-emoji-menu";
import { menuToken, searchMenu } from "./markdown-menu";
import { editingTimeMarkdown } from "./markdown-time";
export type FieldOption = {
  label: string;
  detail?: string;
  insert: string;
  start?: number;
  end?: number;
};
const commands = slashMenuCompletions.filter(
  (item) => item.label !== "/link-document",
);
const inline = commands.filter((item) => item.inline);

export function fieldCompletions(prefix: string, inlineOnly = false) {
  const token = menuToken(prefix);
  if (!token) return;
  const catalog =
    token.trigger === ":"
      ? emojiMenuCompletions
      : inlineOnly
        ? inline
        : commands;
  const options: FieldOption[] = searchMenu(catalog, token.query)
    .slice(0, 60)
    .map(({ label, detail, template }) => {
      if (label === "/time")
        return { label, detail, insert: editingTimeMarkdown() + "\n" };
      if (template === undefined) return { label, detail, insert: label };
      const first = /\$\{([^}]*)\}/.exec(template);
      const insert = template.replace(/\$\{([^}]*)\}/g, "$1");
      return first
        ? {
            label,
            detail,
            insert,
            start: first.index,
            end: first.index + first[1].length,
          }
        : { label, detail, insert };
    });
  if (options.length) return { from: token.from, options };
}
