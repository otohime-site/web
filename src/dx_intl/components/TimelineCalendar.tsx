import clsx from "clsx"
import { useLayoutEffect, useMemo, useRef } from "react"
import { Link } from "wouter"
import IconChevronLeft from "~icons/mdi/chevron-left"
import IconChevronRight from "~icons/mdi/chevron-right"

import {
  formatDate,
  formatMonth,
  formatTime,
  formatWeekdayNarrow,
} from "../../common/utils/datetime"

import classes from "./TimelineCalendar.module.css"

interface TimelineEntry {
  time: string
  hash: string
}

interface CalendarMonth {
  key: string
  first: Date
  // Entries by day of the month, oldest first.
  days: Map<number, TimelineEntry[]>
}

// Months that have entries, newest first. Months without entries are left
// out, so long breaks don't add scrolling.
const buildMonths = (entries: TimelineEntry[]): CalendarMonth[] => {
  const months = new Map<string, CalendarMonth>()
  for (const entry of entries.toSorted((a, b) =>
    a.time.localeCompare(b.time),
  )) {
    const date = new Date(entry.time)
    const key = `${date.getFullYear()}-${date.getMonth()}`
    let month = months.get(key)
    if (month == null) {
      month = {
        key,
        first: new Date(date.getFullYear(), date.getMonth(), 1),
        days: new Map(),
      }
      months.set(key, month)
    }
    month.days.set(date.getDate(), [
      ...(month.days.get(date.getDate()) ?? []),
      entry,
    ])
  }
  return [...months.values()].toReversed()
}

const daysIn = (first: Date): number =>
  new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()

// Sunday first, from a known Sunday (2023-01-01).
const weekdays = Array.from({ length: 7 }, (_, i) =>
  formatWeekdayNarrow(new Date(2023, 0, 1 + i)),
)

const TimelineCalendar = ({
  entries,
  selectedHash,
  hrefFor,
}: {
  entries: TimelineEntry[]
  selectedHash?: string
  hrefFor: (hash: string) => string
}) => {
  const scrollerRef = useRef<HTMLDivElement>(null)
  const months = useMemo(() => buildMonths(entries), [entries])
  const years = [...new Set(months.map((m) => m.first.getFullYear()))]
  const selected = entries.find((entry) => entry.hash === selectedHash)
  const selectedDate = selected != null ? new Date(selected.time) : undefined
  const isSelectedDay = (month: CalendarMonth, day: number) =>
    selectedDate != null &&
    selectedDate.getFullYear() === month.first.getFullYear() &&
    selectedDate.getMonth() === month.first.getMonth() &&
    selectedDate.getDate() === day

  // Bring the selected day (else the newest month) into view inside the
  // scroller; "nearest" leaves the page alone. Only on a new selection or new
  // data, so it never fights the user's own scrolling.
  useLayoutEffect(() => {
    const scroller = scrollerRef.current
    const target =
      scroller?.querySelector("[aria-current='date']") ??
      scroller?.querySelector("section")
    target?.scrollIntoView({ block: "nearest", inline: "nearest" })
    // Not read inside: a new selection or new months should re-scroll.
    // eslint-disable-next-line react/exhaustive-effect-dependencies
  }, [selectedHash, months.length])

  // Scroll the rail to a year's newest month. Not scrollIntoView, which
  // would also scroll the page to line the month up.
  const jumpToYear = (year: number) => {
    const scroller = scrollerRef.current
    const month = scroller?.querySelector(`[data-year="${year}"]`)
    if (scroller == null || month == null) return
    const offset =
      month.getBoundingClientRect().top - scroller.getBoundingClientRect().top
    scroller.scrollTo({ top: scroller.scrollTop + offset, behavior: "smooth" })
  }

  // Narrow screens show one month at a time, newest on the right.
  const page = (direction: -1 | 1) => {
    const scroller = scrollerRef.current
    scroller?.scrollBy({
      left: direction * scroller.clientWidth,
      behavior: "smooth",
    })
  }

  return (
    <div className={classes.calendar}>
      {years.length > 1 ? (
        <div className={classes.years}>
          {years.map((year) => (
            <button key={year} type="button" onClick={() => jumpToYear(year)}>
              {year}
            </button>
          ))}
        </div>
      ) : null}
      <div className={classes.pager}>
        <button type="button" aria-label="較早的月份" onClick={() => page(-1)}>
          <IconChevronLeft aria-hidden />
        </button>
        <button type="button" aria-label="較新的月份" onClick={() => page(1)}>
          <IconChevronRight aria-hidden />
        </button>
      </div>
      <div ref={scrollerRef} className={classes.scroller}>
        {months.map((month) => {
          const selectedDayEntries =
            selectedDate != null && isSelectedDay(month, selectedDate.getDate())
              ? month.days.get(selectedDate.getDate())
              : undefined
          return (
            <section
              key={month.key}
              className={classes.month}
              data-year={month.first.getFullYear()}
            >
              <h3>{formatMonth(month.first)}</h3>
              <div aria-hidden className={classes.weekdays}>
                {weekdays.map((weekday) => (
                  <span key={weekday}>{weekday}</span>
                ))}
              </div>
              {/* A seven-column grid: day 1 starts under its weekday and
                  the rest wrap into weeks on their own. */}
              <ol
                className={classes.days}
                style={
                  {
                    "--first-column": month.first.getDay() + 1,
                  } as React.CSSProperties
                }
              >
                {Array.from({ length: daysIn(month.first) }, (_, i) => {
                  const day = i + 1
                  const dayEntries = month.days.get(day)
                  return (
                    <li key={day}>
                      {dayEntries == null ? (
                        <span className={classes.day}>{day}</span>
                      ) : (
                        <Link
                          aria-current={
                            isSelectedDay(month, day) ? "date" : undefined
                          }
                          aria-label={`${formatDate(
                            new Date(dayEntries[0].time),
                          )}，${dayEntries.length} 筆紀錄`}
                          className={clsx(classes.day, classes.active)}
                          href={`~${hrefFor(dayEntries.at(-1)!.hash)}`}
                        >
                          {day}
                          {dayEntries.length > 1 ? (
                            <span aria-hidden className={classes.count}>
                              {dayEntries.length}
                            </span>
                          ) : null}
                        </Link>
                      )}
                    </li>
                  )
                })}
              </ol>
              {selectedDayEntries != null && selectedDayEntries.length > 1 ? (
                <nav aria-label="同一天的紀錄" className={classes.times}>
                  {selectedDayEntries.map((entry) => (
                    <Link
                      key={entry.hash}
                      aria-current={
                        entry.hash === selectedHash ? "page" : undefined
                      }
                      href={`~${hrefFor(entry.hash)}`}
                    >
                      <time dateTime={entry.time}>
                        {formatTime(new Date(entry.time))}
                      </time>
                    </Link>
                  ))}
                </nav>
              ) : null}
            </section>
          )
        })}
      </div>
    </div>
  )
}

export default TimelineCalendar
