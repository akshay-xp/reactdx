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
      <div class="fixed inset-0 z-50 flex items-center justify-center bg-fg/30 p-4 font-sans text-fg text-xs">
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="editor-dialog-title"
          // Portaled out of the panel's root, so the scrim sets the panel's type.
          class="flex w-80 max-w-full flex-col gap-2 rounded border border-border bg-bg p-3 shadow-md"
          onKeyDown={(event) => {
            // DevTools opens its drawer on Escape.
            if (event.key !== "Escape") return
            event.stopPropagation()
            props.onClose()
          }}
        >
          <h2 id="editor-dialog-title" class="font-medium">
            Custom editor
          </h2>
          <label class="flex flex-col gap-1">
            <span class="text-muted">URL template</span>
            <input
              ref={field}
              type="text"
              autocomplete="off"
              placeholder="idea://open?file={path}&line={line}"
              class="h-6 rounded-md bg-surface px-2 font-mono text-fg outline-none focus:ring-1 focus:ring-accent"
              value={draft()}
              onInput={(event) => setDraft(event.currentTarget.value)}
              onKeyDown={(event) => event.key === "Enter" && save()}
            />
          </label>
          <p class="text-muted">
            <code class="font-mono">{"{path} {line} {column}"}</code> are filled
            in.
          </p>
          <Show when={url()}>
            {(href) => (
              <p class="truncate text-muted" title={href()}>
                {`${props.name} opens `}
                <code class="font-mono text-fg">{href()}</code>
              </p>
            )}
          </Show>
          <div class="flex justify-end gap-1">
            <button
              type="button"
              class="h-6 cursor-pointer rounded px-2 text-muted hover:bg-selected hover:text-fg"
              onClick={() => props.onClose()}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!valid()}
              class="h-6 cursor-pointer rounded bg-accent px-2 text-bg disabled:cursor-default disabled:opacity-50"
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
