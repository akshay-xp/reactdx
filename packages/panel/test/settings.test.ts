import { expect, test } from "vitest"
import { createSettings, type StoredSettings } from "../src/settings.ts"

// A store whose stored values arrive when `arrive` is called.
function slowStore(stored: StoredSettings) {
  const saved: StoredSettings[] = []
  let arrive = () => {}
  const store = {
    get: () =>
      new Promise<StoredSettings>((resolve) => {
        arrive = () => resolve(stored)
      }),
    set: (values: StoredSettings) => {
      saved.push(values)
    },
  }
  return { store, saved, arrive: () => arrive() }
}
const settled = () => new Promise((resolve) => setTimeout(resolve))

test("hook names start off, then take the stored value", async () => {
  const { store, arrive } = slowStore({ hookNames: true })
  const settings = createSettings(store)
  expect(settings.hookNames()).toBe(false)
  arrive()
  await settled()
  expect(settings.hookNames()).toBe(true)
})

test("a change is saved, and a stored value arriving later doesn't undo it", async () => {
  const { store, saved, arrive } = slowStore({ hookNames: false })
  const settings = createSettings(store)
  settings.setHookNames(true)
  arrive()
  await settled()
  expect(settings.hookNames()).toBe(true)
  expect(saved).toEqual([{ hookNames: true }])
})

test("the editor starts Auto, then takes the stored one", async () => {
  const { store, arrive } = slowStore({ editor: "cursor" })
  const settings = createSettings(store)
  expect(settings.editor()).toBe("auto")
  arrive()
  await settled()
  expect(settings.editor()).toBe("cursor")
})

test("a chosen editor is saved and kept over a late stored one", async () => {
  const { store, saved, arrive } = slowStore({ editor: "cursor" })
  const settings = createSettings(store)
  settings.setEditor("zed")
  arrive()
  await settled()
  expect(settings.editor()).toBe("zed")
  expect(saved).toEqual([{ editor: "zed" }])
})

test("each setting keeps its own change: hook names don't block the editor", async () => {
  const { store, arrive } = slowStore({ hookNames: false, editor: "webstorm" })
  const settings = createSettings(store)
  settings.setHookNames(true)
  arrive()
  await settled()
  expect(settings.hookNames()).toBe(true)
  expect(settings.editor()).toBe("webstorm")
})

test("an unknown stored editor stays Auto", async () => {
  const { store, arrive } = slowStore({ editor: "vim" })
  const settings = createSettings(store)
  arrive()
  await settled()
  expect(settings.editor()).toBe("auto")
})

test("a custom editor and its template are stored and come back", async () => {
  const { store, saved, arrive } = slowStore({
    editor: "custom",
    editorTemplate: "idea://open?file={path}",
  })
  const settings = createSettings(store)
  expect(settings.editorTemplate()).toBe("")
  arrive()
  await settled()
  expect(settings.editor()).toBe("custom")
  expect(settings.editorTemplate()).toBe("idea://open?file={path}")
  settings.setEditorTemplate("subl://{path}")
  expect(settings.editorTemplate()).toBe("subl://{path}")
  expect(saved).toEqual([{ editorTemplate: "subl://{path}" }])
})

test("a stored template that isn't text is ignored", async () => {
  const { store, arrive } = slowStore({ editorTemplate: 42 })
  const settings = createSettings(store)
  arrive()
  await settled()
  expect(settings.editorTemplate()).toBe("")
})
