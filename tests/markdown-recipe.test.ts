import assert from "node:assert/strict"
import { test } from "node:test"
import {
  parseRecipe,
  recipeSourceOffset,
  renderRecipe,
} from "@/lib/markdown-recipe"

const source = `---
type: recipe
portions: 4
---
## Ingredienser
- 3spk smør
- 1-1,5 tsk. salt
- 1/2 løg
- peber
## Fremgangsmåde
Brug {{smør}}, {{SALT}} og {{løg}} i 5 min. {{ukendt}} \`{{smør}}\``

test("changing only portions scales the list and references together", () => {
  const recipe = parseRecipe(source)!
  assert.equal(source.slice(recipe.from, recipe.to), "4")
  const doubled = source.slice(0, recipe.from) + "8" + source.slice(recipe.to)
  assert.ok(
    renderRecipe(doubled).includes(
      "- 6 spk smør\n- 2–3 tsk. salt\n- 1 løg\n- peber\n## Fremgangsmåde\nBrug 6 spk, 2–3 tsk. og 1 i 5 min. {{ukendt}} `{{smør}}`",
    ),
  )
  assert.ok(
    renderRecipe(
      source.replace("portions:", "basePortions: 8\nportions:"),
    ).includes("1,5 spk smør"),
  )
})

test("ordinary notes, invalid yields, duplicate names and code stay literal", () => {
  for (const note of [
    source.replace("recipe", "other"),
    source.replace("4", "0"),
  ]) {
    assert.equal(renderRecipe(note), note)
  }
  assert.ok(
    renderRecipe(source.replace("- peber", "- 4 g smør")).includes(
      "Brug {{smør}}",
    ),
  )
  assert.ok(
    renderRecipe(source + "\n~~~\n{{salt}}\n~~~").endsWith(
      "~~~\n{{salt}}\n~~~",
    ),
  )
})

test("task offsets still point into the source after scaling", () => {
  const note = source + "\n- [ ] Serve"
  assert.equal(
    recipeSourceOffset(note, renderRecipe(note).indexOf("[ ]")),
    note.indexOf("[ ]"),
  )
})

const english = `---
type: recipe
servings: 6
baseServings: 4
---
## Ingredients
- 1 1/2 cups flour
- ½ oz chocolate
- 1.5 fl oz milk
- 1 lb butter
## Directions
Mix {{flour}}, {{chocolate}}, {{milk}}, {{butter}}.`

test("English amounts and servings work without a locale", () => {
  const recipe = parseRecipe(english)!
  assert.equal(english.slice(recipe.from, recipe.to), "6")
  assert.ok(
    renderRecipe(english).endsWith(
      "Mix 2.25 cups, 0.75 oz, 2.25 fl oz, 1.5 lb.",
    ),
  )
})

test("localized headings, units and decimal formatting", () => {
  const note = english
    .replace("type:", "locale: de-DE\ntype:")
    .replace("Ingredients", "Zutaten")
    .replace("Directions", "Zubereitung")
    .replace("cups", "EL")
  assert.ok(renderRecipe(note).includes("Mix 2,25 EL"))
  assert.ok(
    renderRecipe(note.replace("de-DE", "bad_tag")).includes("Mix 2.25 EL"),
  )
})

test("custom section titles and units support other languages", () => {
  const note = `---
type: recipe
portions: 8
ingredientsHeading: Składniki
methodHeading: Przygotowanie
---
## Składniki
- 1½ [łyżki] cukru
## Przygotowanie
Dodaj {{cukru}}.`
  assert.ok(renderRecipe(note).endsWith("Dodaj 3 łyżki."))
})
