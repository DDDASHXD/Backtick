import assert from "node:assert/strict";
import { test } from "node:test";
import { tableCompletions } from "../lib/table-completions";

test("table commands replace just the query and select the first placeholder", () => {
  const menu = tableCompletions("abc /link", [])!;
  assert.equal(menu.from, 4);
  assert.deepEqual(menu.options[0], {
    label: "/link",
    detail: "[text](url)",
    insert: "[text](url)",
    start: 1,
    end: 5,
  });
  assert.equal(tableCompletions("/bo", [])?.options[0].insert, "****");
  assert.equal(tableCompletions("https:/", []), undefined);
  assert.equal(tableCompletions("=SUM(A1:", []), undefined);
  assert.ok(
    tableCompletions(":smi", [])?.options.some((o) => o.insert === ":smile:"),
  );
  assert.equal(tableCompletions("12:", []), undefined);
  const people = [{ id: "1", name: "Ada", email: "ada@example.org" }];
  assert.equal(
    tableCompletions("hello @ad", people)?.options[0].insert,
    "@(ada@example.org)",
  );
  assert.equal(tableCompletions("ada@ex", people), undefined);
});
