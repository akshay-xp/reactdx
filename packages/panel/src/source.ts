import {
  AnyMap,
  originalPositionFor,
  type TraceMap,
} from "@jridgewell/trace-mapping"
import type { CallSite, SourceRef } from "@reactdx/messages"
import type { EditorChoice } from "./editor"

// 1-based line and column; `file` absolute, or relative to the dev server's root.
export type SourceLocation = { file: string; line: number; column: number }

// What the inspector needs: a page source resolved to a file, and opening it.
export type Sources = {
  resolve(source: SourceRef): Promise<SourceLocation | null>
  open(
    location: SourceLocation,
    choice: EditorChoice,
  ): Promise<"opened" | "copied">
  // The variable a hook call is assigned to (src/names.ts), if any.
  hookName(site: CallSite): Promise<string | null>
}

// The full form: what's copied, and the header's title.
export const locationText = ({ file, line, column }: SourceLocation) =>
  `${file}:${line}:${column}`

// The header's short form: the file's name and the line.
export const label = ({ file, line }: SourceLocation) =>
  `${file.slice(file.lastIndexOf("/") + 1)}:${line}`

export const WEB = /^https?:/
// The last map comment in a script (a bundle can quote others before it).
const MAP_COMMENT = /\/\/[#@] sourceMappingURL=(\S+)\s*$/

// A source URL as a path: a served file is relative to the server's root.
function pathOf(url: string) {
  const parsed = new URL(url)
  const path = decodeURIComponent(parsed.pathname)
  if (parsed.protocol === "file:") return path
  return WEB.test(url) ? path.slice(1) : url
}

function decodeDataUrl(url: string) {
  const comma = url.indexOf(",")
  const body = url.slice(comma + 1)
  if (!url.slice(0, comma).endsWith(";base64")) return decodeURIComponent(body)
  const bytes = Uint8Array.from(atob(body), (c) => c.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

// Maps a React 19 call site in a served script to its original file, through the
// script's source map. Only the page's web scripts (and data: maps) are read.
// A Server Component's frame is a file on the server (M7 #79): with the page's
// `origin`, its map comes from Next's dev server, which serves server chunks'
// maps at /__nextjs_source-map.
export function createSourceResolver(
  fetch: typeof globalThis.fetch,
  origin?: () => Promise<string>,
) {
  const text = async (url: string) => {
    const response = await fetch(url)
    if (!response.ok) throw new Error(`${response.status} for ${url}`)
    return response.text()
  }
  const load = async (scriptUrl: string) => {
    const comment = MAP_COMMENT.exec(await text(scriptUrl))?.[1]
    if (!comment) return null
    const mapUrl = new URL(comment, scriptUrl).href
    if (mapUrl.startsWith("data:"))
      return AnyMap(decodeDataUrl(mapUrl), scriptUrl)
    if (!WEB.test(mapUrl)) return null
    return AnyMap(await text(mapUrl), mapUrl)
  }
  // Per script for the panel's lifetime; a failed load is tried again next time.
  const consumers = new Map<string, Promise<TraceMap | null>>()
  const loadServer = async (fileUrl: string) => {
    const from = origin && (await origin())
    if (!from || !WEB.test(from)) return null
    const mapUrl = `${from}/__nextjs_source-map?filename=${encodeURIComponent(fileUrl)}`
    return AnyMap(await text(mapUrl), mapUrl)
  }
  const consumerFor = (scriptUrl: string) => {
    let consumer = consumers.get(scriptUrl)
    if (!consumer) {
      consumer = scriptUrl.startsWith("file:")
        ? loadServer(scriptUrl)
        : load(scriptUrl)
      consumers.set(scriptUrl, consumer)
      consumer.catch(() => consumers.delete(scriptUrl))
    }
    return consumer
  }
  return async (source: SourceRef): Promise<SourceLocation | null> => {
    if ("file" in source) return source
    const { url, line, column } = source
    const server = url.startsWith("file:")
    if (server ? !origin : !WEB.test(url)) return null
    try {
      const map = await consumerFor(url)
      const original =
        map && originalPositionFor(map, { line, column: column - 1 })
      if (original?.source && original.line)
        return {
          file: pathOf(original.source),
          line: original.line,
          column: original.column + 1,
        }
      // A server chunk's own path is no use to open.
      return server ? null : { file: pathOf(url), line, column }
    } catch {
      return null
    }
  }
}
