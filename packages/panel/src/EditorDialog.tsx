import { createSignal, onCleanup, onMount, Show } from "solid-js"
import { Portal } from "solid-js/web"
import { editorUrl } from "./editor"
import type { SourceLocation } from "./source"

// The custom editor's URL template (#98, docs/panel.md, Editors): a modal over
// the panel, with the URL this component would open. Save needs {path}.
export function EditorDialog(props: {
  template: string
  name: string
  location: SourceLocation
  onSave: (template: string) => void
  onClose: () => void
}) {
  const [draft, setDraft] = createSignal(props.template)
  const url = () =>
    editorUrl({ editor: "custom", template: draft() }, props.location)
  const valid = () => draft().includes("{path}")
  let field!: HTMLInputElement
  // Focus goes back where it was (the editor chevron) when it closes.
  const before = document.activeElement as HTMLElement | null
  onMount(() => field.focus())
  onCleanup(() => {
    if (before?.isConnected) before.focus()
  })
  const save = () => {
    if (!valid()) return
    props.onSave(draft())
    props.onClose()
  }
  return (
    <Portal>
      <div class="fixed inset-0 z-50 flex items-center justify-center bg-fg/30 p-4">
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="editor-dialog-title"
          class="flex w-full max-w-md flex-col gap-2 rounded-lg border border-border bg-bg p-3 font-mono text-fg shadow-lg"
          onKeyDown={(event) => {
            // DevTools opens its drawer on Escape.
            if (event.key !== "Escape") return
            event.stopPropagation()
            props.onClose()
          }}
        >
          <h2 id="editor-dialog-title" class="font-semibold">
            Custom editor
          </h2>
          <label class="flex flex-col gap-1">
            <span class="text-muted">URL template</span>
            <input
              ref={field}
              type="text"
              autocomplete="off"
              placeholder="idea://open?file={path}&line={line}"
              class="rounded bg-surface px-1.5 py-0.5 text-fg outline-none focus:ring-1 focus:ring-accent"
              value={draft()}
              onInput={(event) => setDraft(event.currentTarget.value)}
              onKeyDown={(event) => event.key === "Enter" && save()}
            />
          </label>
          <p class="text-muted">{"{path} {line} {column} are filled in."}</p>
          <Show when={url()}>
            {(href) => (
              <p class="truncate text-muted" title={href()}>
                {`${props.name} opens ${href()}`}
              </p>
            )}
          </Show>
          <div class="flex justify-end gap-2">
            <button
              type="button"
              class="cursor-pointer px-1.5 text-accent hover:underline"
              onClick={() => props.onClose()}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!valid()}
              class="cursor-pointer rounded bg-accent px-3 text-bg disabled:cursor-default disabled:opacity-50"
              onClick={save}
            >
              Save
            </button>
          </div>
        </div>
      </div>
    </Portal>
  )
}
