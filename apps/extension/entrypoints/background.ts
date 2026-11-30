import {
  type ClearHighlightMessage,
  type DeletePathMessage,
  type EditMessage,
  type ExpandedMessage,
  type ExpandMessage,
  type ForceMessage,
  type GetStateMessage,
  type HighlightMessage,
  type InjectAgentMessage,
  type InspectedMessage,
  type InspectMessage,
  type OutlinesMessage,
  type PickedMessage,
  type PickMessage,
  type RenamePathMessage,
  type RerenderMessage,
  type ResyncMessage,
  STALE_TITLE,
  type StateReply,
  type SubscribeMessage,
  type TabStateMessage,
  type TreeBatchMessage,
  toolbarIcons,
  toolbarState,
  type ValueMessage,
  type ValueStoredMessage,
  type ValueTextMessage,
} from "@reactdx/messages"
import type { Browser } from "wxt/browser"

type Port = Browser.runtime.Port

// Holds only open ports, never page data: the content script owns the tab's
// state. Browsers reset per-tab icons and titles on a new document, so a page
// without React keeps the manifest's "no React" default.
// Pages content scripts run in. Browser pages (chrome://, about:) never get them.
const isWebPage = (url?: string) => /^(https?|file):/.test(url ?? "")

export default defineBackground(() => {
  const panels = new Map<number, Set<Port>>()
  // Each watched tab's relay port, which carries its tree batches.
  const trees = new Map<number, Port>()

  browser.runtime.onMessage.addListener(
    (message: TabStateMessage | InjectAgentMessage, sender, sendResponse) => {
      const tabId = sender.tab?.id
      if (sender.frameId !== 0 || tabId === undefined) return
      if (message.type === "state") {
        const { icon, title } = toolbarState(message.renderers)
        browser.action.setIcon({ tabId, path: toolbarIcons(icon) })
        browser.action.setTitle({ tabId, title })
        for (const port of panels.get(tabId) ?? []) port.postMessage(message)
        // A panel opened before this document loaded: start its watch.
        sendResponse({ watch: panels.has(tabId) } satisfies StateReply)
      }
      if (message.type === "inject-agent") {
        // Chrome can pin the sender's document, so a navigation in between can't redirect it.
        const { documentId } = sender as { documentId?: string }
        browser.scripting.executeScript({
          target: documentId
            ? { tabId, documentIds: [documentId] }
            : { tabId, frameIds: [0] },
          world: "MAIN",
          files: ["/agent.js"],
        })
      }
    },
  )

  const connectTree = (port: Port) => {
    const tabId = port.sender?.tab?.id
    if (port.sender?.frameId !== 0 || tabId === undefined) return
    trees.get(tabId)?.disconnect()
    trees.set(tabId, port)
    port.onDisconnect.addListener(() => {
      if (trees.get(tabId) === port) trees.delete(tabId)
    })
    port.onMessage.addListener(
      (
        message:
          | TreeBatchMessage
          | PickedMessage
          | InspectedMessage
          | ExpandedMessage
          | ValueTextMessage
          | ValueStoredMessage,
      ) => {
        const ports = panels.get(tabId)
        if (!ports) return unwatch(tabId)
        for (const panel of ports) panel.postMessage(message)
      },
    )
  }

  // Tells the relay to stop watching; it closes the port. A port that only
  // drops is the background stopping, which the relay rides out.
  const unwatch = (tabId: number) => {
    trees.get(tabId)?.postMessage({ type: "unwatch" })
    trees.delete(tabId)
  }

  // Open tabs loaded without ReactDX's hook: say a reload is needed, until the
  // next page load resets the title.
  browser.runtime.onInstalled.addListener(async () => {
    for (const tab of await browser.tabs.query({}))
      if (tab.id !== undefined && isWebPage(tab.url))
        browser.action.setTitle({ tabId: tab.id, title: STALE_TITLE })
  })

  // The tab's state, to these panels. No content script (a browser page) means
  // no React.
  const report = (tabId: number, ports: Iterable<Port>) =>
    browser.tabs
      .sendMessage(tabId, { type: "get-state" } satisfies GetStateMessage, {
        frameId: 0,
      })
      .then(
        (state: TabStateMessage) => {
          for (const port of ports) port.postMessage(state)
        },
        // No relay: a browser page, a document still loading (a navigation's
        // subscribe can beat its relay), or (Chrome) a tab open since before
        // the install, which a reload fixes. Only that last one is loaded:
        // the relay runs at document_start.
        () =>
          browser.tabs.get(tabId).then((tab) => {
            const loading = tab.status !== "complete"
            for (const port of ports)
              port.postMessage({
                type: "state",
                renderers: [],
                stale: isWebPage(tab.url) && !loading,
                loading,
              } satisfies TabStateMessage)
          }),
      )

  // A relay stays silent without React: once the page has loaded, a watching
  // panel learns it's not "loading" any more.
  browser.tabs.onUpdated.addListener((tabId, change) => {
    const ports = panels.get(tabId)
    if (change.status === "complete" && ports) report(tabId, ports)
  })

  browser.runtime.onConnect.addListener((port) => {
    if (port.name === "tree") return connectTree(port)
    if (port.name !== "panel") return
    port.onMessage.addListener(
      (
        message:
          | SubscribeMessage
          | ResyncMessage
          | HighlightMessage
          | ClearHighlightMessage
          | PickMessage
          | OutlinesMessage
          | InspectMessage
          | ExpandMessage
          | EditMessage
          | DeletePathMessage
          | RenamePathMessage
          | RerenderMessage
          | ForceMessage
          | ValueMessage,
      ) => {
        // Commands go to the tab's relay, which validates them (parseTreeCommand).
        const { tabId, ...command } = message
        if (message.type !== "subscribe") {
          trees.get(tabId)?.postMessage(command)
          return
        }
        const ports = panels.get(tabId) ?? new Set()
        panels.set(tabId, ports.add(port))
        port.onDisconnect.addListener(() => {
          ports.delete(port)
          if (ports.size) return
          panels.delete(tabId)
          unwatch(tabId)
        })
        report(tabId, [port])
      },
    )
  })
})
