import {
  type PropsWithChildren,
  type ReactNode,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
} from "react"

import {
  closeFrame,
  type FrameMode,
  listenForEscape,
  preventLeaving,
  preventRestart,
  setFrameHeight,
  showFrame,
} from "../frame"

import classes from "./Panel.module.css"

interface PanelProps {
  title?: string
  mode: FrameMode
  /** False while closing would leave an upload in an unknown state. */
  closable: boolean
  /** Working: triggering the bookmarklet again changes nothing. */
  busy?: boolean
  actions?: ReactNode
}

/** The whole visible bookmarklet. The iframe takes its size from this. */
const Panel = ({
  title = "更新 Otohime 成績單",
  mode,
  closable,
  busy = false,
  actions,
  children,
}: PropsWithChildren<PanelProps>) => {
  const titleId = useId()
  const panelRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    showFrame(mode)
    // A card must not take the focus away from the page.
    if (mode === "dialog") panelRef.current?.focus()
  }, [mode])

  useLayoutEffect(() => {
    const panel = panelRef.current
    if (panel == null) return
    const observer = new ResizeObserver(() =>
      setFrameHeight(panel.offsetHeight),
    )
    observer.observe(panel)
    return () => observer.disconnect()
  }, [])

  useEffect(
    () => (closable ? listenForEscape(closeFrame) : preventLeaving()),
    [closable],
  )

  useEffect(() => (busy ? preventRestart() : undefined), [busy])

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-labelledby={titleId}
      tabIndex={-1}
      className={classes.panel}
    >
      <h2 id={titleId}>{title}</h2>
      <div className={classes.body}>{children}</div>
      {actions != null ? (
        <div className={classes.actions}>{actions}</div>
      ) : null}
    </div>
  )
}

export default Panel
