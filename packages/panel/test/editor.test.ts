import { expect, test } from "vitest"
import { type EditorIO, editorUrl, openInEditor } from "../src/editor.ts"

const origin = "http://localhost:5218"
const location = { file: "/a/src/Counter.jsx", line: 13, column: 7 }
const vite = `${origin}/__open-in-editor?file=%2Fa%2Fsrc%2FCounter.jsx%3A13%3A7`
const next = `${origin}/__nextjs_launch-editor?file=%2Fa%2Fsrc%2FCounter.jsx&line1=13&column1=7`

// Answers each URL from `routes` (404 with a page otherwise), recording requests.
function io(routes: Record<string, () => Response | Promise<Response>>) {
  const requests: string[] = []
  const copied: string[] = []
  const launched: string[] = []
  const editor: EditorIO = {
    fetch: (async (input: string | URL | Request) => {
      const url = String(input)
      requests.push(url)
      return routes[url]?.() ?? new Response("<h1>404</h1>", { status: 404 })
    }) as typeof fetch,
    origin: async () => origin,
    copy: (text) => copied.push(text),
    launch: (url) => launched.push(url),
  }
  return { editor, requests, copied, launched }
}

test("Vite's endpoint opens it", async () => {
  const { editor, requests, copied } = io({ [vite]: () => new Response("") })
  expect(await openInEditor(location, "auto", editor)).toBe("opened")
  expect(requests).toEqual([vite])
  expect(copied).toEqual([])
})

test("else Next's endpoint opens it", async () => {
  const { editor, requests } = io({
    [next]: () => new Response(null, { status: 204 }),
  })
  expect(await openInEditor(location, "auto", editor)).toBe("opened")
  expect(requests).toEqual([vite, next])
})

test.each<[string, Record<string, () => Response | Promise<Response>>]>([
  ["neither answers", {}],
  [
    "both answer with a page",
    {
      [vite]: () => new Response("<html></html>"),
      [next]: () => new Response("<html></html>"),
    },
  ],
  [
    "the requests fail",
    {
      [vite]: () => Promise.reject(new TypeError("offline")),
      [next]: () => Promise.reject(new TypeError("offline")),
    },
  ],
])("when %s, file:line:column is copied", async (_, routes) => {
  const { editor, copied } = io(routes)
  expect(await openInEditor(location, "auto", editor)).toBe("copied")
  expect(copied).toEqual(["/a/src/Counter.jsx:13:7"])
})

test("each named editor has a URL for an absolute location", () => {
  expect(editorUrl("vscode", location)).toBe(
    "vscode://file/a/src/Counter.jsx:13:7",
  )
  expect(editorUrl("cursor", location)).toBe(
    "cursor://file/a/src/Counter.jsx:13:7",
  )
  expect(editorUrl("zed", location)).toBe("zed://file/a/src/Counter.jsx:13:7")
  expect(editorUrl("webstorm", location)).toBe(
    "webstorm://open?file=%2Fa%2Fsrc%2FCounter.jsx&line=13&column=7",
  )
})

test("Auto, or a relative path, has no editor URL", () => {
  expect(editorUrl("auto", location)).toBeUndefined()
  const relative = { ...location, file: "src/Counter.jsx" }
  for (const editor of ["vscode", "cursor", "webstorm", "zed"] as const)
    expect(editorUrl(editor, relative)).toBeUndefined()
})

test("a named editor opens by its URL, without asking the dev server", async () => {
  const { editor, requests, launched } = io({})
  expect(await openInEditor(location, "vscode", editor)).toBe("opened")
  expect(launched).toEqual(["vscode://file/a/src/Counter.jsx:13:7"])
  expect(requests).toEqual([])
})

test("a named editor with a relative path asks the dev server, as Auto", async () => {
  const relative = { ...location, file: "src/Counter.jsx" }
  const { editor, requests, launched } = io({})
  await openInEditor(relative, "zed", editor)
  expect(requests[0]).toBe(
    `${origin}/__open-in-editor?file=src%2FCounter.jsx%3A13%3A7`,
  )
  expect(launched).toEqual([])
})

test("a Windows path is absolute too, with slashes in the URL", () => {
  for (const file of ["C:\\a\\src\\Counter.jsx", "C:/a/src/Counter.jsx"])
    expect(editorUrl("vscode", { ...location, file })).toBe(
      "vscode://file/C:/a/src/Counter.jsx:13:7",
    )
})

test("WebStorm takes a Windows path as is, with slashes", () => {
  expect(
    editorUrl("webstorm", { ...location, file: "C:\\a\\src\\Counter.jsx" }),
  ).toBe("webstorm://open?file=C%3A%2Fa%2Fsrc%2FCounter.jsx&line=13&column=7")
})
