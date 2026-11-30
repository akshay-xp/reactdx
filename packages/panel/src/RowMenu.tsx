import { For, onCleanup, onMount, Show } from "solid-js"
import { Portal } from "solid-js/web"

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
        class="fixed z-50 min-w-44 rounded-md border border-border bg-bg py-1 text-fg shadow-lg"
        style={{ left: `${props.x}px`, top: `${props.y}px` }}
        onKeyDown={onKeyDown}
        onContextMenu={(event) => event.preventDefault()}
      >
        <For each={props.items}>
          {(item) => (
            <>
              <Show when={item.separated}>
                <hr class="my-1 border-border" />
              </Show>
              <button
                type="button"
                {...(item.checked === undefined
                  ? { role: "menuitem" }
                  : { role: "menuitemradio", "aria-checked": item.checked })}
                class="block w-full px-3 py-1 text-left hover:bg-selected focus:bg-selected focus:outline-none"
                // Closed first, so focus is back where it was before the item
                // runs: what it opens (a dialog) returns focus there too.
                onClick={() => {
                  props.onClose()
                  item.run()
                }}
              >
                {item.label}
              </button>
            </>
          )}
        </For>
      </div>
    </Portal>
  )
}
