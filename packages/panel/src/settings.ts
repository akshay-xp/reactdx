import { createSignal } from "solid-js"
import { EDITORS, type Editor } from "./editor"
import type { Settings } from "./Inspector"

// As read back from the extension's store: anything, from any version.
export type StoredSettings = {
  hookNames?: unknown
  editor?: unknown
  editorTemplate?: unknown
}

// The panel's settings over the extension's store (storage.local). They start
// at their defaults and take the stored values when they arrive, unless the
// developer changed that one first: a late read must not undo their choice.
export function createSettings(store: {
  get(): Promise<StoredSettings>
  set(values: StoredSettings): void
}): Settings {
  const stored = store.get()
  // One setting: its default, and which stored values count.
  const setting = <T>(
    key: keyof StoredSettings,
    initial: T,
    valid: (value: unknown) => value is T,
  ) => {
    const [value, setValue] = createSignal(initial)
    let changed = false
    stored.then((values) => {
      if (!changed && valid(values[key])) setValue(() => values[key] as T)
    })
    const set = (next: T) => {
      changed = true
      setValue(() => next)
      store.set({ [key]: next })
    }
    return [value, set] as const
  }
  const [hookNames, setHookNames] = setting(
    "hookNames",
    false,
    (value): value is boolean => typeof value === "boolean",
  )
  const [editor, setEditor] = setting(
    "editor",
    "auto" as Editor,
    (value): value is Editor => EDITORS.includes(value as Editor),
  )
  const [editorTemplate, setEditorTemplate] = setting(
    "editorTemplate",
    "",
    (value): value is string => typeof value === "string",
  )
  return {
    hookNames,
    setHookNames,
    editor,
    setEditor,
    editorTemplate,
    setEditorTemplate,
  }
}
