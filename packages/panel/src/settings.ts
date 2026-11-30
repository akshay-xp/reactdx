import { createSignal } from "solid-js"
import { EDITORS, type Editor } from "./editor"
import type { Settings } from "./Inspector"

// As read back from the extension's store: anything, from any version.
export type StoredSettings = { hookNames?: unknown; editor?: unknown }

// The panel's settings over the extension's store (storage.local). They start
// at their defaults and take the stored values when they arrive, unless the
// developer changed that one first: a late read must not undo their choice.
export function createSettings(store: {
  get(): Promise<StoredSettings>
  set(values: StoredSettings): void
}): Settings {
  const [hookNames, setHookNames] = createSignal(false)
  const [editor, setEditor] = createSignal<Editor>("auto")
  const changed = new Set<keyof StoredSettings>()
  store.get().then((stored) => {
    if (!changed.has("hookNames")) setHookNames(stored.hookNames === true)
    if (!changed.has("editor") && EDITORS.includes(stored.editor as Editor))
      setEditor(stored.editor as Editor)
  })
  return {
    hookNames,
    setHookNames(on) {
      changed.add("hookNames")
      setHookNames(on)
      store.set({ hookNames: on })
    },
    editor,
    setEditor(chosen) {
      changed.add("editor")
      setEditor(chosen)
      store.set({ editor: chosen })
    },
  }
}
