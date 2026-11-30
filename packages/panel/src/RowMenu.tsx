import { For, onCleanup, onMount, Show } from "solid-js"
import { Portal } from "solid-js/web"
import { Glyph } from "./Toolbar"

// `checked` makes it one of a set of choices (a menuitemradio); `separated`
// draws a line above it.
export type MenuItem = {
  label: string
  run: () => void
  checked?: boolean
  separated?: boolean
}

// A right-click menu at the pointer (docs/panel.md, Row menu). Closes on a
// choice, Escape, a press elsewhere, a scroll, a resize or the panel losing focus.
export function RowMenu(props: {
  x: number
  y: number
  items: MenuItem[]
  onClose: () => void
}) {
  let menu!: HTMLDivElement
  // Focus goes back where it was (the row) when the menu closes.
  const before = document.activeElement as HTMLElement | null
  const items = () => [
    ...menu.querySelectorAll<HTMLElement>("[role^=menuitem]"),
  ]
  // A menu of choices keeps a column for the check, so labels line up.
  const choices = () => props.items.some((item) => item.checked !== undefined)
  const outside = (event: Event) => {
    if (!menu.contains(event.target as Node)) props.onClose()
  }
  const close = () => props.onClose()
  onMount(() => {
    // Kept inside the panel.
    const { width, height } = menu.getBoundingClientRect()
    menu.style.left = `${Math.max(0, Math.min(props.x, innerWidth - width))}px`
    menu.style.top = `${Math.max(0, Math.min(props.y, innerHeight - height))}px`
    items()[0]?.focus()
    document.addEventListener("pointerdown", outside, true)
    document.addEventListener("scroll", close, true)
    window.addEventListener("blur", close)
    window.addEventListener("resize", close)
  })
  onCleanup(() => {
    document.removeEventListener("pointerdown", outside, true)
    document.removeEventListener("scroll", close, true)
    window.removeEventListener("blur", close)
    window.removeEventListener("resize", close)
    // Unless focus already moved on elsewhere.
    const at = document.activeElement
    const kept = !at || at === document.body || menu.contains(at)
    if (kept && before?.isConnected) before.focus()
  })
  const onKeyDown = (event: KeyboardEvent) => {
    const all = items()
    const at = all.indexOf(document.activeElement as HTMLElement)
    if (event.key === "Escape") props.onClose()
    else if (event.key === "ArrowDown") all[(at + 1) % all.length]?.focus()
    else if (event.key === "ArrowUp")
      all[(at - 1 + all.length) % all.length]?.focus()
    else return
    event.preventDefault()
  }
  return (
    <Portal>
      <div
        ref={menu}
        role="menu"
        tabIndex={-1}
        // Portaled out of the panel's root, so it sets the panel's type itself.
        class="fixed z-50 min-w-40 rounded border border-border bg-bg py-0.5 font-sans text-fg text-xs shadow-md"
        style={{ left: `${props.x}px`, top: `${props.y}px` }}
        onKeyDown={onKeyDown}
        onContextMenu={(event) => event.preventDefault()}
      >
        <For each={props.items}>
          {(item) => (
            <>
              <Show when={item.separated}>
                <hr class="my-0.5 border-border" />
              </Show>
              <button
                type="button"
                {...(item.checked === undefined
                  ? { role: "menuitem" }
                  : { role: "menuitemradio", "aria-checked": item.checked })}
                class="flex h-6 w-full items-center gap-1.5 px-2 text-left hover:bg-selected focus:bg-selected focus:outline-none"
                // Closed first, so focus is back where it was before the item
                // runs: what it opens (a dialog) returns focus there too.
                onClick={() => {
                  props.onClose()
                  item.run()
                }}
              >
                <Show when={choices()}>
                  <span class="flex w-3 shrink-0 justify-center text-accent">
                    <Show when={item.checked}>
                      <Glyph size={12}>
                        <path d="M20 6 9 17l-5-5" />
                      </Glyph>
                    </Show>
                  </span>
                </Show>
                {item.label}
              </button>
            </>
          )}
        </For>
      </div>
    </Portal>
  )
}
