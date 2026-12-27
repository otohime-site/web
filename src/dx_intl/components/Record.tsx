import clsx from "clsx"
import { useLayoutEffect, useRef } from "react"

import { ResultOf } from "../../graphql"
import { dxIntlRecordsFields } from "../models/fragments.graphql"
import Grade from "./Grade"
import PlayerIcon from "./PlayerIcon"
import { ClassRank, CourseRank } from "./Ranks"
import Rating from "./Rating"

import classes from "./Record.module.css"

const Record = ({
  record,
  condensed = false,
}: {
  record: ResultOf<typeof dxIntlRecordsFields>
  // Compact variant hides the title once the top bar becomes sticky.
  condensed?: boolean
}) => {
  const titleRef = useRef<HTMLDivElement>(null)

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
    // Re-measure when the web font swaps in (title is first laid out with
    // the fallback font) or when the container resizes.
    const observer = new ResizeObserver(update)
    observer.observe(content)
    observer.observe(container)
    return () => observer.disconnect()
    // The title and layout are not read here, but a change in either needs a
    // re-measure that ResizeObserver may not see.
    // eslint-disable-next-line react/exhaustive-effect-dependencies
  }, [record.title, condensed])

  const content = (
    <div className={clsx(classes.record, condensed && classes.condensed)}>
      <div className={classes["primary-row"]}>
        <Rating rating={record.rating} legacy={record.rating_legacy} />
        <div className={classes["card-name"]}>{record.card_name}</div>
      </div>
      {condensed ? null : (
        <div className={classes["secondary-row"]}>
          <div
            ref={titleRef}
            className={clsx(classes.title, classes[record.trophy])}
            title={record.title}
          >
            <span>{record.title}</span>
          </div>
          <div className={classes.ranks}>
            {record.class_rank != null ? (
              <ClassRank classRank={record.class_rank} />
            ) : null}
            {record.course_rank != null ? (
              <CourseRank courseRank={record.course_rank} />
            ) : null}
            {record.class_rank == null &&
            record.course_rank == null &&
            record.grade != null ? (
              <Grade grade={record.grade} />
            ) : null}
          </div>
        </div>
      )}
    </div>
  )
  if (condensed || record.icon == null) return content
  return (
    <div className={classes["with-icon"]}>
      <PlayerIcon icon={record.icon} />
      {content}
    </div>
  )
}

export default Record
