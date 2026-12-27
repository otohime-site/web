// This is a dual-usage bookmarklet entry
// Which should work with Vite dev server and
// production build (which will be copied to dist/)

// Everything is inside the function, as this can run again on the same page.
;(() => {
  const HEAD_LOCAL = `
<script type="module">
  import RefreshRuntime from "https://localhost:8080/@react-refresh"
  RefreshRuntime.injectIntoGlobalHook(window)
  window.$RefreshReg$ = () => {}
  window.$RefreshSig$ = () => (type) => type
  window.__vite_plugin_react_preamble_installed__ = true
</script>
<script type="module" src="https://localhost:8080/@vite/client"></script>
<script type="module" src="https://localhost:8080/src/bookmarklet/entry.tsx"></script>
`
  // The query skips a cached bundle that expects go.js to style the frame.
  // The frame is hidden until the bundle shows it, so report a failed load here.
  const HEAD_PROD = `
<script type="module" src="https://otohi.me/ryugujo.js?v=2" onerror="alert('無法載入 Otohime，請稍後再試。'); frameElement.remove()"></script>
`
  // Read these first: closing a finished frame below removes them.
  const injected = document.currentScript?.getAttribute("src") ?? ""
  const token = (
    document.body.getAttribute("data-otohime-token") ?? ""
  ).replace(/[^0-9a-z]/g, "")

  const running = document.getElementById("otohime-frame")
  if (running != null) {
    // It closes itself on this event, unless it is in the middle of something.
    running.dispatchEvent(new Event("otohime-restart"))
    if (running.isConnected) {
      if (running.style.visibility !== "hidden") return
      // Still hidden: it is loading, or it has failed and would block forever.
      running.remove()
    }
  }

  // src/bookmarklet/frame.ts takes care of the size, position and looks.
  const frame = document.createElement("iframe")
  frame.id = "otohime-frame"
  frame.title = "Otohime"
  frame.style.position = "fixed"
  frame.style.width = "0"
  frame.style.height = "0"
  frame.style.border = "0"
  frame.style.visibility = "hidden"
  const head = injected.includes("localhost") ? HEAD_LOCAL : HEAD_PROD
  frame.srcdoc = `
<html>
  <head>
    <meta name="color-scheme" content="light dark">
    ${head}
  </head>
  <body data-otohime-token="${token}"></body>
</html>
`
  document.body.appendChild(frame)
})()
