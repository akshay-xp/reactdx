import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { after, before, test } from "node:test"
import { startFixture } from "../fixtures/start.ts"
import type { BrowserName } from "./launch.ts"
import { openPanelText, panelFor, selectListed, until } from "./panel-text.ts"

// Opening goes through the dev server, which launches the editor its env names:
// a stub (e2e/editor/code) that records its arguments. Named `code`, both Vite
// and Next pass it `file:line:column`. Chrome only: Firefox's panel is out of reach.
const name = process.env.E2E_BROWSER as BrowserName
const only = process.env.E2E_FIXTURE
const repo = path.resolve(import.meta.dirname, "..")
const vite = path.join(repo, "fixtures/vite/src/Counter.jsx:13:7")
const fixtures = [
  { fixture: "18", script: "fixture:18", port: 5218, opens: vite },
  { fixture: "19", script: "fixture:19", port: 5219, opens: vite },
  {
    fixture: "next",
    script: "fixture:next",
    port: 5220,
    opens: path.join(repo, "fixtures/next/app/Counter.jsx:15:7"),
  },
  // A static server: neither endpoint answers, so the location is copied.
  { fixture: "multi", script: "fixture:multi", port: 5221, opens: undefined },
].filter((f) => name === "chrome" && (only === undefined || f.fixture === only))

const logs = mkdtempSync(path.join(tmpdir(), "reactdx-editor-"))
const log = path.join(logs, "launched.txt")
const stops: (() => void)[] = []
// Node 24 hangs on a file with hooks and no tests (Firefox, --fixture=prod).
if (fixtures.length) {
  before(async () => {
    const stub = path.join(import.meta.dirname, "editor/code")
    Object.assign(process.env, {
      LAUNCH_EDITOR: stub,
      REACT_EDITOR: stub,
      REACTDX_EDITOR_LOG: log,
    })
    for (const { script, port } of fixtures)
      stops.push(await startFixture(script, port))
  })
  after(() => {
    for (const stop of stops) stop()
    rmSync(logs, { recursive: true, force: true })
  })
}

const launched = async () => {
  try {
    return readFileSync(log, "utf8")
  } catch {
    return ""
  }
}

for (const { fixture, port, opens } of fixtures)
  test(`${fixture}: Open in editor reaches the dev server, else copies`, async () => {
    const { browser, page, panel } = await panelFor(
      name,
      `http://localhost:${port}`,
      "after",
    )
    try {
      await page.waitForSelector("[data-testid=counter]")
      await selectListed(panel, "Counter")
      const frame = panel.frame
      assert.ok(frame)
      const button = "[data-testid=open-editor]"
      await frame.waitForSelector(button)
      const title = await frame.$eval("[data-testid=source] [title]", (el) =>
        el.getAttribute("title"),
      )
      await frame.evaluate(() =>
        document.addEventListener("copy", (event) => {
          const area = event.target as HTMLTextAreaElement
          document.body.dataset.copied = area.value
        }),
      )
      // A trusted click (copying needs a user gesture), found afresh: a re-send
      // can re-render the row.
      await frame.click(button)
      if (opens) {
        // A fresh Next server compiles its 404 page for Vite's endpoint first,
        // which takes seconds, before Next's own endpoint is asked.
        const text = await until(launched, (t) => t.includes(opens), 20_000)
        assert.ok(
          text.includes(opens),
          `log never contained ${opens} (button for ${title}): ${text}`,
        )
      } else {
        const inspector = await until(panel.inspector, (t) =>
          t.includes("Copied"),
        )
        assert.ok(inspector.includes("Copied"), inspector)
        const copied = await frame.evaluate(() => document.body.dataset.copied)
        assert.equal(copied, title)
      }
    } finally {
      await browser.close()
    }
  })

// A chosen editor opens by its URL (#98): the panel's window.open is recorded
// instead of reaching the OS. The choice comes back in a new DevTools. On 18,
// as React 18's _debugSource gives an absolute path (Vite's maps on 19 give
// src/Counter.jsx, which falls back to Auto).
for (const { port } of fixtures.filter((f) => f.fixture === "18"))
  test("18: a chosen or custom editor opens by URL and stays chosen", async () => {
    const url = `http://localhost:${port}`
    const { browser, page, panel } = await panelFor(name, url, "after")
    try {
      await page.waitForSelector("[data-testid=counter]")
      await selectListed(panel, "Counter")
      const frame = panel.frame
      assert.ok(frame)
      await frame.waitForSelector("[data-testid=open-editor]")
      await panel.press("Choose editor")
      const cursor = await frame.waitForFunction(() =>
        [...document.querySelectorAll("[role=menuitemradio]")].find(
          (item) => item.textContent === "Cursor",
        ),
      )
      await (cursor as unknown as { click(): Promise<void> }).click()
      const title = await frame.$eval("[data-testid=source] [title]", (el) =>
        el.getAttribute("title"),
      )
      await frame.evaluate(() => {
        window.open = (url) => {
          document.body.dataset.launched = String(url)
          return null
        }
      })
      // The dev server isn't asked: its stub's log (shared by this file's
      // tests) doesn't grow.
      const before = await launched()
      await frame.click("[data-testid=open-editor]")
      const launchedUrl = await frame.evaluate(
        () => document.body.dataset.launched,
      )
      assert.equal(launchedUrl, `cursor://file${title}`)
      assert.equal(await launched(), before)

      // A custom template, through its modal.
      await panel.press("Choose editor")
      const custom = await frame.waitForFunction(() =>
        [...document.querySelectorAll("[role=menuitemradio]")].find(
          (item) => item.textContent === "Custom…",
        ),
      )
      await (custom as unknown as { click(): Promise<void> }).click()
      await frame.type(
        "[role=dialog] input",
        "idea://open?file={path}&line={line}",
      )
      await panel.press("Save")
      await frame.click("[data-testid=open-editor]")
      const customUrl = await frame.evaluate(
        () => document.body.dataset.launched,
      )
      assert.equal(
        customUrl,
        `idea://open?file=${title?.replace(/:\d+:\d+$/, "")}&line=13`,
      )

      await panel.close()
      const next = await browser.newPage()
      await next.goto(url)
      await next.waitForSelector("[data-testid=counter]")
      const again = await openPanelText(name, browser)
      await selectListed(again, "Counter")
      const text = await until(again.inspector, (t) =>
        t.includes("Open in custom editor"),
      )
      assert.ok(text.includes("Open in custom editor"), text)
    } finally {
      await browser.close()
    }
  })
