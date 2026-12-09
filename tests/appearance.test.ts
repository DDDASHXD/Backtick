import assert from "node:assert/strict"
import { test } from "node:test"
import { runInNewContext } from "node:vm"

import {
  brandPresets,
  brandVariables,
  contrastRatio,
  normalizeBrandColor,
  prepareInstanceAppearanceUpdate,
  resolveInstanceAppearance,
  resolveThemeMode,
} from "../lib/appearance"
import { getAppearanceBootScript } from "../lib/appearance-bootstrap"
import {
  appearanceStorageKey,
  behaviourDefaults,
  defaultPersonalAppearance,
  editorDefaults,
  getAppearanceChanges,
  interfaceDefaults,
  parseAppearancePatch,
  readCachedAppearance,
  resolvePersonalAppearance,
} from "../lib/personal-appearance"
import { editorViewModes } from "../lib/view-mode"

test("legacy users and instances keep the built-in palette and follow the system", () => {
  assert.deepEqual(resolveInstanceAppearance(), {
    defaultMode: "system",
    brandColor: null,
  })
  assert.deepEqual(
    resolveInstanceAppearance({ defaultMode: "invalid", brandColor: "red" }),
    {
      defaultMode: "system",
      brandColor: null,
    }
  )
  assert.equal(resolveThemeMode(undefined, "system"), "system")
})

test("inheriting follows instance defaults while explicit System ignores them", () => {
  assert.equal(resolveThemeMode(null, "light"), "light")
  assert.equal(resolveThemeMode("inherit", "dark"), "dark")
  assert.equal(resolveThemeMode("system", "dark"), "system")
  assert.equal(resolveThemeMode("dark", "light"), "dark")
})

test("the instance appearance write rules reject unauthorized callers and invalid values", () => {
  assert.equal(
    prepareInstanceAppearanceUpdate(undefined, "dark", null).ok,
    false
  )
  assert.equal(
    prepareInstanceAppearanceUpdate("member", "dark", null).ok,
    false
  )
  assert.equal(
    prepareInstanceAppearanceUpdate("admin", "inherit", null).ok,
    false
  )
  assert.equal(
    prepareInstanceAppearanceUpdate("admin", "dark", "#12ab").ok,
    false
  )
  assert.deepEqual(prepareInstanceAppearanceUpdate("admin", "dark", null), {
    ok: true,
    appearance: { defaultMode: "dark", brandColor: null },
  })
  assert.deepEqual(
    prepareInstanceAppearanceUpdate("admin", "light", " #7d52f4 "),
    {
      ok: true,
      appearance: { defaultMode: "light", brandColor: "#7D52F4" },
    }
  )
  assert.equal(normalizeBrandColor("#fff; color:red"), null)
  assert.equal(normalizeBrandColor(["#FFFFFF"]), null)
})

test("presets and extreme custom colors maintain contrast on light and dark surfaces", () => {
  for (const color of [
    "#000000",
    "#FFFFFF",
    "#808080",
    ...brandPresets.map((preset) => preset.color),
  ]) {
    const vars = brandVariables(color)
    assert.equal(vars["--instance-brand"], color)
    assert.ok(
      contrastRatio(color, vars["--instance-brand-foreground"]!) >= 4.5,
      color
    )
    assert.ok(
      contrastRatio("#E4E4E4", vars["--instance-brand-on-light"]!) >= 4.5,
      color
    )
    assert.ok(
      contrastRatio("#303030", vars["--instance-brand-on-dark"]!) >= 4.5,
      color
    )
  }
  assert.deepEqual(brandVariables(null), {})
})

test("legacy accounts retain their theme and get the original text, navigation, and editor defaults", () => {
  assert.deepEqual(resolvePersonalAppearance({}), {
    revision: 0,
    preferences: defaultPersonalAppearance,
  })
  assert.deepEqual(
    resolvePersonalAppearance({
      themeMode: "light",
      appearance: { mobileNavigation: "auto", editorLineNumbers: false },
    }),
    {
      revision: 0,
      preferences: {
        ...defaultPersonalAppearance,
        theme: "light",
        mobileNavigation: "right",
        editorLineNumbers: false,
      },
    }
  )
})

test("personal appearance patches only include edited fields and reject invalid values", () => {
  assert.deepEqual(
    getAppearanceChanges(defaultPersonalAppearance, {
      theme: "inherit",
      textSize: "large",
      editorLineNumbers: false,
    }),
    { textSize: "large", editorLineNumbers: false }
  )
  const patch = {
    theme: "inherit",
    mobileNavigation: "right",
    autoCollapseSidebar: false,
    editorLineNumbers: false,
  }
  assert.deepEqual(parseAppearancePatch(patch), patch)
  assert.deepEqual(parseAppearancePatch({ mobileNavigation: "auto" }), {
    mobileNavigation: "right",
  })
  for (const invalid of [
    {},
    { textSize: "45px" },
    { autoCollapseSidebar: "false" },
    { editorLineNumbers: "false" },
    { editorTheme: "invalid" },
    { editorFontSize: "16px" },
    { editorLineWrap: "true" },
    JSON.parse('{"__proto__": {"editorTheme": "light"}}'),
    { mobileNavigation: "bottom", theme: "dark" },
    { theme: "dark", userId: "another-account" },
    { "appearance.editorLineNumbers": false },
    null,
    [],
  ]) {
    assert.equal(parseAppearancePatch(invalid), null)
  }
})

test("editor settings survive the cache round trip and reset independently of interface settings", () => {
  const preferences = {
    ...defaultPersonalAppearance,
    textSize: "large",
    autoCollapseSidebar: false,
    editorTheme: "sepia",
    editorFontSize: "extra-large",
    editorLineWrap: false,
    editorHighlightActiveLine: false,
    editorSpellcheck: true,
  } as const
  const snapshot = { preferences, revision: 3 }
  assert.deepEqual(readCachedAppearance(JSON.stringify(snapshot)), snapshot)
  assert.deepEqual(getAppearanceChanges(preferences, editorDefaults), {
    editorTheme: "app",
    editorFontSize: "app",
    editorLineWrap: true,
    editorHighlightActiveLine: true,
    editorSpellcheck: false,
  })
  assert.deepEqual(getAppearanceChanges(preferences, interfaceDefaults), {
    textSize: "default",
    autoCollapseSidebar: true,
  })
})

test("the default editor view is Split for existing accounts and cached preferences", () => {
  const { defaultEditorView, ...legacyPreferences } = defaultPersonalAppearance
  assert.equal(defaultEditorView, "split")
  assert.equal(resolvePersonalAppearance({}).preferences.defaultEditorView, "split")
  assert.equal(
    readCachedAppearance(JSON.stringify({ revision: 3, preferences: legacyPreferences }))
      ?.preferences.defaultEditorView,
    "split"
  )
  assert.equal(
    resolvePersonalAppearance({ appearance: { defaultEditorView: "view" } })
      .preferences.defaultEditorView,
    "split"
  )
})

test("the default editor view accepts only views available in the note editor", () => {
  for (const mode of editorViewModes) {
    const patch = { defaultEditorView: mode }
    assert.deepEqual(parseAppearancePatch(patch), patch)
    const snapshot = resolvePersonalAppearance({ appearance: patch })
    assert.equal(snapshot.preferences.defaultEditorView, mode)
    assert.deepEqual(readCachedAppearance(JSON.stringify(snapshot)), snapshot)
  }
  for (const invalid of ["view", "edit", "slides", "auto", null, true]) {
    assert.equal(parseAppearancePatch({ defaultEditorView: invalid }), null)
  }
  assert.deepEqual(
    getAppearanceChanges(
      { ...defaultPersonalAppearance, defaultEditorView: "preview", editorLineNumbers: false },
      behaviourDefaults
    ),
    { defaultEditorView: "split" }
  )
})

test("the first-paint script applies only this account's cache before hydration", () => {
  const account = "account-one"
  const serverSnapshot = resolvePersonalAppearance({})
  const cached = JSON.stringify({
    revision: 4,
    preferences: {
      theme: "light",
      textSize: "extra-large",
      mobileNavigation: "left",
      editorLineNumbers: false,
    },
  })
  assert.deepEqual(readCachedAppearance(cached), {
    revision: 4,
    preferences: {
      ...defaultPersonalAppearance,
      theme: "light",
      textSize: "extra-large",
      mobileNavigation: "left",
      editorLineNumbers: false,
    },
  })
  const script = getAppearanceBootScript({
    userId: account,
    snapshot: serverSnapshot,
    defaultMode: "system",
    brandColor: "#2563EB",
    systemDarkQuery: "(prefers-color-scheme: dark)",
  })

  const boot = (getItem: (key: string) => string | null) => {
    const dataset = {}
    const styles = new Map<string, string>()
    runInNewContext(script, {
      document: {
        documentElement: {
          dataset,
          style: { setProperty: styles.set.bind(styles) },
        },
      },
      localStorage: { getItem },
      matchMedia: () => ({ matches: true }),
    })
    assert.equal(styles.get("--instance-brand"), "#2563EB")
    return dataset
  }
  const browser = new Map([[appearanceStorageKey(account), cached]])
  assert.deepEqual(
    boot((key) => browser.get(key) ?? null),
    {
      appAppearance: "light",
      appTextSize: "extra-large",
      appMobileNavigation: "left",
    }
  )
  const legacyCache = cached.replace('"left"', '"auto"')
  assert.equal(
    readCachedAppearance(legacyCache)?.preferences.mobileNavigation,
    "right"
  )
  assert.deepEqual(
    boot(() => legacyCache),
    {
      appAppearance: "light",
      appTextSize: "extra-large",
      appMobileNavigation: "right",
    }
  )

  const defaults = {
    appAppearance: "dark",
    appTextSize: "default",
    appMobileNavigation: "right",
  }
  const otherAccount = new Map([[appearanceStorageKey("account-two"), cached]])
  assert.deepEqual(
    boot((key) => otherAccount.get(key) ?? null),
    defaults
  )
  assert.deepEqual(
    boot(() => {
      throw new Error("storage disabled")
    }),
    defaults
  )
  for (const invalid of [
    "{corrupt",
    '{"revision":4,"preferences":{"theme":"light"}}',
    cached.replace('"left"', '"invalid"'),
  ]) {
    assert.equal(readCachedAppearance(invalid), null)
    assert.deepEqual(
      boot(() => invalid),
      defaults
    )
  }
})
