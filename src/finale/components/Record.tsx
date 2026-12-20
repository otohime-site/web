import clsx from "clsx"
import { useLayoutEffect, useRef } from "react"

import { ResultOf } from "../../graphql"
import { finaleRecordsFields } from "../models/fragments.graphql"
import Class from "./Class"
import Rating from "./Rating"

import dxClasses from "../../dx_intl/components/Record.module.css"
import classes from "./Record.module.css"

// The player's game identity, laid out like the DX card: the rating plate
// and card name, then the title plate and class. FiNALE's own plates
// (rating, title, class) stay.
const Record = ({
  record,
  condensed = false,
}: {
  record: ResultOf<typeof finaleRecordsFields>
  // Compact variant hides the title once the top bar becomes sticky.
  condensed?: boolean
}) => {
  const titleRef = useRef<HTMLDivElement>(null)

  // Long titles scroll, at a speed that follows their length; short ones
  // stay still.
  useLayoutEffect(() => {
    const container = titleRef.current
    const content = container?.querySelector("span")
    if (!container || !content) return
    const update = () => {
      content.style.animationDuration = `${
        content.clientWidth > container.clientWidth
          ? Math.max(
              1,
              Math.round((content.clientWidth / container.clientWidth) * 5),
            )
          : 0
      }s`
    }
    update()
    // Re-measure when the web font swaps in or the card resizes.
    const observer = new ResizeObserver(update)
    observer.observe(content)
    observer.observe(container)
    return () => observer.disconnect()
    // The title and layout are not read here, but a change in either needs a
    // re-measure that ResizeObserver may not see.
    // eslint-disable-next-line react/exhaustive-effect-dependencies
  }, [record.title, condensed])

  return (
    <div className={clsx(dxClasses.record, condensed && dxClasses.condensed)}>
      <div className={dxClasses["primary-row"]}>
        <Rating rating={record.rating} />
        <div className={dxClasses["card-name"]}>{record.card_name}</div>
      </div>
      {condensed ? null : (
        <>
          <div className={dxClasses["secondary-row"]}>
            <div ref={titleRef} className={classes.title} title={record.title}>
              <span>{record.title}</span>
            </div>
            {record.class != null ? (
              <div className={dxClasses.ranks}>
                <Class rawClass={record.class} />
              </div>
            ) : null}
          </div>
          {record.max_rating >= 0 ? (
            <div className={classes["max-rating"]}>
              Max Rating <strong>{record.max_rating.toFixed(2)}</strong>
            </div>
          ) : null}
        </>
      )}
    </div>
  )
}

export default Record
