import { createRoot } from "react-dom/client"

import "../bookmarklet.css"
import "../global.css"
import host from "../host"
import GraphQLTokenProvider from "./components/GraphQLTokenProvider"
import { claimFrame, closeFrame } from "./frame"
import DxIntl from "./pages/DxIntl"

const token = document.body.getAttribute("data-otohime-token")

const failWith = (message: string) => {
  alert(message)
  closeFrame()
}

if (!claimFrame()) {
  // The one that is already running stays.
} else if (
  token !== null &&
  window.parent.location.host === (host as string) &&
  // Transfer moved from /transfer to /settings; accept both so stale
  // pages keep working during the transition.
  ["/transfer", "/settings"].includes(window.parent.location.pathname)
) {
  // "/" (same origin) is also the default when targetOrigin is omitted.
  window.parent.postMessage({ token: token }, "/")
} else if (window.parent.location.host !== "maimaidx-eng.com") {
  failWith("請到支援的官方成績單網站觸發這個 Bookmarklet。")
} else if (!token) {
  failWith("缺乏權杖，請確定您的 Bookmarklet 正確。")
} else {
  const container = document.createElement("div")
  container.setAttribute("id", "otohime-root")
  container.setAttribute("lang", "zh-TW")
  document.body.appendChild(container)
  createRoot(container).render(
    <GraphQLTokenProvider token={token}>
      <DxIntl />
    </GraphQLTokenProvider>,
  )
}
