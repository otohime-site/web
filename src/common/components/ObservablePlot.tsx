import * as Plot from "@observablehq/plot"
import { useLayoutEffect, useRef } from "react"

import classes from "./ObservablePlot.module.css"

interface ObservablePlotProps {
  ariaLabel: string
  className?: string
  options: (width: number) => Plot.PlotOptions
  // Called on click with the datum under the pointer (the plot's value),
  // when a pointer mark has one.
  onValueClick?: (value: unknown) => void
}

// Primarily a responsive wrapper: it rebuilds an Observable Plot whenever its
// container width changes, while page-specific plot options stay at call sites.
const ObservablePlot = ({
  ariaLabel,
  className,
  options,
  onValueClick,
}: ObservablePlotProps) => {
  const containerRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const container = containerRef.current
    if (container == null) return

    let renderedWidth = 0
    const render = () => {
      const width = Math.floor(container.getBoundingClientRect().width)
      if (width <= 0 || width === renderedWidth) return

      const plot = Plot.plot({
        ...options(width),
        ariaLabel,
        width,
        style:
          "background: transparent; color: var(--text-1); " +
          "font-family: inherit; " +
          "--plot-background: var(--c-surface-2);",
      })
      container.replaceChildren(plot)
      renderedWidth = width
    }

    render()
    const resizeObserver = new ResizeObserver(render)
    resizeObserver.observe(container)

    // The next render swaps the old chart out in one step. Emptying the
    // container here would leave it briefly empty while render() measures
    // it, shrinking the page and letting any scroll position snap back.
    return () => resizeObserver.disconnect()
  }, [ariaLabel, options])

  return (
    <div
      ref={containerRef}
      className={[classes.plot, className].filter(Boolean).join(" ")}
      data-clickable={onValueClick != null || undefined}
      onClick={
        onValueClick == null
          ? undefined
          : () => {
              const plot = containerRef.current?.firstElementChild as
                | (Element & { value?: unknown })
                | null
              if (plot?.value != null) onValueClick(plot.value)
            }
      }
    />
  )
}

export { ObservablePlot }
export type { ObservablePlotProps }
