import { type TreeKind, type TreeOp, treeBatch } from "@reactdx/messages"
import { fireEvent, render } from "@solidjs/testing-library"
import { expect, test } from "vitest"
import { Toolbar } from "../src/Toolbar"
import { TreeView } from "../src/TreeView"
import { createTreeStore } from "../src/tree"

const add = (
  id: number,
  parentId: number,
  name: string,
  index = 0,
  kind: TreeKind = "function",
): TreeOp => ({
  op: "add",
  id,
  parentId,
  rootId: 1,
  kind,
  name,
  key: null,
  index,
})

// App > [Item, div > Item, Item]
const setup = () => {
  const tree = createTreeStore()
  tree.apply(
    treeBatch(1, [
      { op: "reset" },
      add(1, 0, "App"),
      add(2, 1, "Item", 0),
      add(3, 1, "div", 1, "host"),
      add(4, 3, "Item", 0),
      add(5, 1, "Item", 2),
    ]),
  )
  const { container } = render(() => (
    <>
      <Toolbar tree={tree} />
      <TreeView tree={tree} rootId={1} />
    </>
  ))
  const search = container.querySelector(
    "[data-testid=search]",
  ) as HTMLInputElement
  const count = () =>
    container.querySelector("[data-testid=search-count]")?.textContent
  const names = () =>
    [...container.querySelectorAll("[data-testid=name]")].map(
      (n) => n.textContent,
    )
  const type = (value: string) => fireEvent.input(search, { target: { value } })
  return { tree, container, search, count, names, type }
}

test("typing shows the counter; Enter and Shift+Enter cycle", () => {
  const { search, count, type } = setup()
  expect(count()).toBeUndefined()
  type("item")
  expect(count()).toBe("1 of 3")
  fireEvent.keyDown(search, { key: "Enter" })
  expect(count()).toBe("2 of 3")
  fireEvent.keyDown(search, { key: "Enter", shiftKey: true })
  expect(count()).toBe("1 of 3")
  type("zzz")
  expect(count()).toBe("0 of 0")
  type("")
  expect(count()).toBeUndefined()
})

test("the clear button empties the search", () => {
  const { tree, container, search, type } = setup()
  const clear = () =>
    container.querySelector("[aria-label='Clear search']") as Element | null
  expect(clear()).toBeNull()
  type("item")
  fireEvent.click(clear() as Element)
  expect(tree.query()).toBe("")
  expect(search.value).toBe("")
  expect(clear()).toBeNull()
})

test("the Show DOM elements toggle shows and hides host rows", () => {
  const { container, names } = setup()
  const toggle = container.querySelector("[data-testid=show-dom]") as Element
  expect(toggle.tagName).toBe("BUTTON")
  expect(toggle.textContent).toBe("")
  expect(toggle.getAttribute("aria-label")).toBe("Show DOM elements")
  expect(toggle.getAttribute("title")).toBe("Show DOM elements")
  expect(toggle.getAttribute("aria-pressed")).toBe("false")
  expect(names()).not.toContain("div")
  fireEvent.click(toggle)
  expect(toggle.getAttribute("aria-pressed")).toBe("true")
  expect(names()).toContain("div")
  fireEvent.click(toggle)
  expect(names()).not.toContain("div")
})

test("the picker button toggles picking and follows a pick", () => {
  const { tree, container } = setup()
  const pick = container.querySelector("[data-testid=pick]") as Element
  expect(pick).not.toBeNull()
  expect(pick.getAttribute("aria-label")).toBe("Pick element")
  expect(pick.getAttribute("title")).toBe("Pick element")
  expect(pick.getAttribute("aria-pressed")).toBe("false")
  fireEvent.click(pick)
  expect(tree.picking()).toBe(true)
  expect(pick.getAttribute("aria-pressed")).toBe("true")
  fireEvent.click(pick)
  expect(tree.picking()).toBe(false)
  fireEvent.click(pick)
  tree.picked(null)
  expect(pick.getAttribute("aria-pressed")).toBe("false")
})

test("the outlines toggle is off at first and switches the tree's outlines", () => {
  const { tree, container } = setup()
  const button = container.querySelector(
    "[data-testid=outlines]",
  ) as HTMLButtonElement
  expect(button).not.toBeNull()
  expect(button.getAttribute("aria-label")).toBe("Outline Suspense on the page")
  expect(button.getAttribute("aria-pressed")).toBe("false")
  expect(tree.outlines()).toBeUndefined()
  fireEvent.click(button)
  expect(button.getAttribute("aria-pressed")).toBe("true")
  expect(tree.outlines()).toBe("suspense")
  fireEvent.click(button)
  expect(button.getAttribute("aria-pressed")).toBe("false")
  expect(tree.outlines()).toBeUndefined()
})

test("the islands toggle shows with a Server Component and takes turns with the Suspense one", () => {
  const { tree, container } = setup()
  expect(container.querySelector("[data-testid=islands]")).toBeNull()

  tree.apply(treeBatch(2, [add(9, 1, "Shop", 3, "server")]))
  const islands = container.querySelector(
    "[data-testid=islands]",
  ) as HTMLButtonElement
  const suspense = container.querySelector(
    "[data-testid=outlines]",
  ) as HTMLButtonElement
  expect(islands.getAttribute("aria-label")).toBe("Light client islands")
  expect(islands.disabled).toBe(false)
  expect(islands.title).toBe("Light client islands")
  fireEvent.click(islands)
  expect(tree.outlines()).toBe("islands")
  expect(islands.getAttribute("aria-pressed")).toBe("true")
  expect(suspense.getAttribute("aria-pressed")).toBe("false")
  fireEvent.click(suspense)
  expect(tree.outlines()).toBe("suspense")
  expect(islands.getAttribute("aria-pressed")).toBe("false")
  fireEvent.click(suspense)
  expect(tree.outlines()).toBeUndefined()
})

test("the flash renders toggle switches the tree's outlines, taking turns with the Suspense one", () => {
  const { tree, container } = setup()
  const flash = container.querySelector(
    "[data-testid=flash]",
  ) as HTMLButtonElement
  const suspense = container.querySelector(
    "[data-testid=outlines]",
  ) as HTMLButtonElement
  expect(flash).not.toBeNull()
  expect(flash.getAttribute("aria-label")).toBe("Flash renders on the page")
  expect(flash.getAttribute("aria-pressed")).toBe("false")
  fireEvent.click(flash)
  expect(tree.outlines()).toBe("renders")
  expect(flash.getAttribute("aria-pressed")).toBe("true")
  fireEvent.click(suspense)
  expect(tree.outlines()).toBe("suspense")
  expect(flash.getAttribute("aria-pressed")).toBe("false")
  fireEvent.click(flash)
  expect(tree.outlines()).toBe("renders")
  fireEvent.click(flash)
  expect(tree.outlines()).toBeUndefined()
})

test("/ focuses the search, unless typing in a field; Esc clears it", () => {
  const { search, count, type } = setup()
  const slash = (target: Element) =>
    fireEvent.keyDown(target, { key: "/", bubbles: true, cancelable: true })
  // fireEvent returns false when the default was prevented.
  expect(slash(document.body)).toBe(false)
  expect(document.activeElement).toBe(search)

  const other = document.createElement("input")
  document.body.append(other)
  try {
    other.focus()
    expect(slash(other)).toBe(true)
    expect(document.activeElement).toBe(other)
  } finally {
    other.remove()
  }

  type("item")
  expect(count()).toBe("1 of 3")
  fireEvent.keyDown(search, { key: "Escape" })
  expect(search.value).toBe("")
  expect(count()).toBeUndefined()
})

test("a Next.js components toggle shows Next's own components, and says how many", () => {
  expect(setup().container.querySelector("[data-testid=next]")).toBeNull()

  const tree = createTreeStore()
  tree.apply(
    treeBatch(1, [
      { op: "reset" },
      add(1, 0, "AppRouter"),
      add(2, 1, "Router"),
      add(3, 2, "Page"),
    ]),
  )
  const { container } = render(() => <Toolbar tree={tree} />)
  const next = container.querySelector(
    "[data-testid=next]",
  ) as HTMLButtonElement
  expect(next).not.toBeNull()
  expect(next.getAttribute("aria-label")).toBe("Show Next.js components")
  expect(next.title).toBe("Show Next.js components · 2 hidden")
  expect(next.getAttribute("aria-pressed")).toBe("false")
  fireEvent.click(next)
  expect(tree.showInternals()).toBe(true)
  expect(next.getAttribute("aria-pressed")).toBe("true")
  expect(next.title).toBe("Show Next.js components · 2 shown")
  fireEvent.click(next)
  expect(tree.showInternals()).toBe(false)
})

test("tree filters come first, then a divider, then the page overlays", () => {
  const tree = createTreeStore()
  tree.apply(
    treeBatch(1, [
      { op: "reset" },
      add(1, 0, "AppRouter"),
      add(2, 1, "Router"),
      add(3, 2, "Page", 0, "server"),
    ]),
  )
  const { container } = render(() => <Toolbar tree={tree} />)
  const ids = [...container.querySelectorAll("button[data-testid]")].map(
    (button) => button.getAttribute("data-testid"),
  )
  expect(ids).toEqual([
    "pick",
    "show-dom",
    "next",
    "flash",
    "outlines",
    "islands",
  ])
  const divider = container.querySelector(
    "[data-testid=toolbar-divider]",
  ) as Element
  expect(divider.getAttribute("aria-hidden")).toBe("true")
  const at = (id: string) =>
    container.querySelector(`[data-testid=${id}]`) as Element
  expect(
    at("next").compareDocumentPosition(divider) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(
    divider.compareDocumentPosition(at("flash")) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
})
