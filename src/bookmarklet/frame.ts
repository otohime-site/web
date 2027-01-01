/**
 * The bookmarklet runs in an iframe that go.js adds to the DX NET page. This
 * module styles that iframe from the inside, so that a cached go.js keeps
 * working, and undoes every change to the page when it closes.
 */

const FRAME_ID = "otohime-frame"

/** A card floating at the bottom, or a dialog with a backdrop. */
export type FrameMode = "card" | "dialog"

// The page belongs to DX NET: prefix everything, and rely on nothing in it.
const PAGE_CSS = `
#${FRAME_ID} {
  position: fixed;
  z-index: 2147483647;
  box-sizing: border-box;
  max-width: none;
  max-height: calc(100vh - 32px);
  max-height: calc(100dvh - 32px);
  margin: 0;
  padding: 0;
  border: 0;
  color-scheme: light dark;
  box-shadow: 0 0 0 1px rgb(128 128 128 / 0.35), 0 8px 32px rgb(0 0 0 / 0.35);
  animation: otohime-in 200ms ease-out;
}
#${FRAME_ID}[data-mode="card"] {
  inset: auto 0 16px;
  width: 400px;
  margin: 0 auto;
  border-radius: 12px;
}
#${FRAME_ID}[data-mode="dialog"] {
  inset: 0;
  width: min(480px, calc(100vw - 32px));
  margin: auto;
  border-radius: 12px;
}
@media (max-width: 600px) {
  #${FRAME_ID}[data-mode="card"] {
    /* Off the edge: iOS Safari has its address bar or home indicator there. */
    inset: auto 0 max(24px, calc(env(safe-area-inset-bottom) + 12px));
    width: calc(100% - 24px);
  }
}
#otohime-backdrop {
  position: fixed;
  z-index: 2147483646;
  inset: 0;
  background: rgb(0 0 0 / 0.45);
}
@keyframes otohime-in {
  from {
    opacity: 0;
    translate: 0 16px;
  }
}
@media (prefers-reduced-motion: reduce) {
  #${FRAME_ID} {
    animation: none;
  }
}
`

const page = window.parent.document
const frame = window.frameElement as HTMLIFrameElement
const pageListeners = new AbortController()
let restartable = true
let style: HTMLStyleElement | undefined
let backdrop: HTMLDivElement | undefined

/**
 * Whether this is the only running bookmarklet. A cached go.js does not check
 * this itself; its extra frame is removed here.
 */
export const claimFrame = (): boolean => {
  const existing = page.getElementById(FRAME_ID)
  if (existing != null && existing !== frame) {
    frame.remove()
    return false
  }
  frame.id = FRAME_ID
  frame.title = "Otohime"
  // From go.js, when the user triggers the bookmarklet again. This does not
  // depend on React, so a crashed panel can be replaced too.
  frame.addEventListener("otohime-restart", () => {
    if (restartable) closeFrame()
  })
  return true
}

export const showFrame = (mode: FrameMode): void => {
  if (style == null) {
    style = page.createElement("style")
    style.textContent = PAGE_CSS
    page.head.appendChild(style)
    // From go.js, which hides the frame.
    frame.removeAttribute("style")
  }
  if (mode === "dialog" && backdrop == null) {
    backdrop = page.createElement("div")
    backdrop.id = "otohime-backdrop"
    page.body.appendChild(backdrop)
  } else if (mode === "card") {
    backdrop?.remove()
    backdrop = undefined
  }
  frame.dataset.mode = mode
}

export const setFrameHeight = (height: number): void => {
  frame.style.height = `${Math.ceil(height)}px`
}

/** Calls back for Esc, whether the frame or the page has the focus. */
export const listenForEscape = (callback: () => void): (() => void) => {
  const listener = (event: KeyboardEvent) => {
    if (event.key === "Escape" && !event.isComposing) callback()
  }
  window.addEventListener("keydown", listener)
  // The signal is for closing: React does not clean up in a removed frame.
  window.parent.addEventListener("keydown", listener, {
    signal: pageListeners.signal,
  })
  return () => {
    window.removeEventListener("keydown", listener)
    window.parent.removeEventListener("keydown", listener)
  }
}

/** Keeps the frame when the bookmarklet is triggered again. */
export const preventRestart = (): (() => void) => {
  restartable = false
  return () => {
    restartable = true
  }
}

/** Asks before leaving the page, which would stop the running code. */
export const preventLeaving = (): (() => void) => {
  const listener = (event: BeforeUnloadEvent) => event.preventDefault()
  window.parent.addEventListener("beforeunload", listener, {
    signal: pageListeners.signal,
  })
  return () => window.parent.removeEventListener("beforeunload", listener)
}

/** Removes everything from the page. This also stops all running code. */
export const closeFrame = (): void => {
  pageListeners.abort()
  // Left by the bookmark itself.
  page.body.removeAttribute("data-otohime-token")
  for (const script of page.querySelectorAll('script[src$="/go.js"]')) {
    script.remove()
  }
  backdrop?.remove()
  style?.remove()
  frame.remove()
}
