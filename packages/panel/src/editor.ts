import { locationText, type SourceLocation } from "./source.ts"

export type EditorIO = {
  fetch: typeof globalThis.fetch
  // The inspected page's origin, where its dev server answers.
  origin(): Promise<string>
  copy(text: string): void
  // Hands an editor's URL to the OS.
  launch(url: string): void
}

// Auto asks the dev server (openInEditor); the rest open by URL: a preset's
// scheme, or the developer's own template.
export const PRESETS = ["auto", "vscode", "cursor", "webstorm", "zed"] as const
export const EDITORS = [...PRESETS, "custom"] as const
export type Editor = (typeof EDITORS)[number]
// A custom editor's URL template: {path}, {line} and {column} are filled in.
export type EditorChoice = { editor: Editor; template?: string }

export const EDITOR_NAMES: Record<Editor, string> = {
  auto: "editor",
  vscode: "VS Code",
  cursor: "Cursor",
  webstorm: "WebStorm",
  zed: "Zed",
  custom: "custom editor",
}

// A scheme needs the absolute path (POSIX or Windows, with slashes), which only
// some dev servers give.
const WINDOWS = /^[A-Za-z]:[\\/]/
const absolute = (file: string) =>
  WINDOWS.test(file)
    ? file.replaceAll("\\", "/")
    : file.startsWith("/")
      ? file
      : undefined

export function editorUrl(
  { editor, template = "" }: EditorChoice,
  location: SourceLocation,
): string | undefined {
  const path = absolute(location.file)
  if (editor === "auto" || !path) return
  const { line, column } = location
  if (editor === "custom")
    return template.includes("{path}")
      ? template
          .replaceAll("{path}", path)
          .replaceAll("{line}", String(line))
          .replaceAll("{column}", String(column))
      : undefined
  if (editor === "webstorm")
    return `webstorm://open?${new URLSearchParams({ file: path, line: String(line), column: String(column) })}`
  // A Windows path's URL starts file/C:/
  return `${editor}://file${path.startsWith("/") ? "" : "/"}${path}:${line}:${column}`
}

// Vite's and Next's dev servers open a file in the developer's editor. Neither is
// detected: each is asked in turn, and only an empty 2xx counts (an app's
// catch-all page doesn't). Otherwise `file:line:column` goes to the clipboard.
export async function openInEditor(
  location: SourceLocation,
  choice: EditorChoice,
  io: EditorIO,
): Promise<"opened" | "copied"> {
  const url = editorUrl(choice, location)
  if (url) {
    io.launch(url)
    return "opened"
  }
  const { file, line, column } = location
  const origin = await io.origin()
  const requests = [
    `${origin}/__open-in-editor?${new URLSearchParams({ file: locationText(location) })}`,
    `${origin}/__nextjs_launch-editor?${new URLSearchParams({ file, line1: String(line), column1: String(column) })}`,
  ]
  for (const url of requests) {
    try {
      const response = await io.fetch(url)
      if (response.ok && (await response.text()) === "") return "opened"
    } catch {}
  }
  io.copy(locationText(location))
  return "copied"
}
