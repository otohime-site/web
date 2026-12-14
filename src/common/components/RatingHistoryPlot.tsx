import { SegmentGroup } from "@ark-ui/react/segment-group"
import * as Plot from "@observablehq/plot"
import { useCallback, useEffect, useMemo, useState } from "react"

import { formatDate } from "../utils/datetime"
import { ObservablePlot } from "./ObservablePlot"
import { SegmentGroupItem } from "./ui/SegmentGroupItem"

import classes from "./RatingHistoryPlot.module.css"

interface RatingHistoryPoint {
  date: Date
  rating: number
}

// A dated event drawn across the chart, such as a game version release.
interface RatingHistoryMarker {
  date: Date
  label: string
  // A shorter name to fall back on where the label doesn't fit.
  shortLabel?: string
}

interface RatingHistoryPlotProps {
  className?: string
  data: RatingHistoryPoint[]
  // The scale's ceiling: sets the padding around the player's range and
  // whether ticks get thousands separators.
  maxRating: number
  // Marks this time on the chart (the history entry being viewed).
  selected?: Date
  // A shorter chart for above a selected entry's changes.
  compact?: boolean
  // Events in date order, each lasting until the next one starts.
  markers?: RatingHistoryMarker[]
  // Called with the upload under the pointer when the chart is clicked.
  onSelect?: (point: RatingHistoryPoint) => void
}

// The width of a marker label as drawn: Plot's 10px text in the game font,
// plus room on either side. Used to drop labels that would collide.
let measureContext: CanvasRenderingContext2D | null | undefined
const labelWidth = (label: string) => {
  measureContext ??= document.createElement("canvas").getContext("2d")
  if (measureContext == null) return label.length * 6.5 + 8
  const family = getComputedStyle(document.documentElement)
    .getPropertyValue("--font-game")
    .trim()
  measureContext.font = `10px ${family || "sans-serif"}`
  return measureContext.measureText(label).width + 14
}

const DAY_MS = 86400000
const ranges = [
  { value: "3m", label: "3 個月", span: 91 * DAY_MS },
  { value: "1y", label: "1 年", span: 365 * DAY_MS },
  { value: "3y", label: "3 年", span: 3 * 365 * DAY_MS },
  { value: "all", label: "全部", span: Infinity },
] as const
type Range = (typeof ranges)[number]["value"]

// Fit the y axis to the ratings in view, padded by 5% of their range (at
// least 0.3% of the scale) so the line never touches the frame, then rounded
// out to tick values. Rounding here rather than with the scale's `nice` lets
// the area start exactly at the axis floor.
const ratingDomain = (
  data: RatingHistoryPoint[],
  maxRating: number,
): [number, number] => {
  if (data.length === 0) return [0, maxRating]
  const ratings = data.map((point) => point.rating)
  const min = Math.min(...ratings)
  const max = Math.max(...ratings)
  const pad = Math.max((max - min) * 0.05, maxRating * 0.003)
  const [lo, hi] = Plot.scale({
    y: { domain: [Math.max(0, min - pad), max + pad], nice: true },
  }).domain as [number, number]
  return [lo, hi]
}

// Shared by the DX International and Finale player-history pages.
const RatingHistoryPlot = ({
  className,
  data,
  maxRating,
  selected,
  compact = false,
  markers,
  onSelect,
}: RatingHistoryPlotProps) => {
  // A rating of 0 means "no rating recorded", not a real value: drop it so
  // it neither draws a spike to the floor nor stretches the axis.
  const points = useMemo(() => data.filter((p) => p.rating > 0), [data])
  const selectedTime = selected?.getTime()
  // Points mark only rating changes, so an entry selected outside them (an
  // upload before the first rating, or after the last change) still widens
  // the history to reach it.
  const ends = [
    points.at(0)?.date.getTime(),
    points.at(-1)?.date.getTime(),
    selectedTime,
  ].filter((time) => time != null)
  const first = ends.length > 0 ? Math.min(...ends) : 0
  const last = ends.length > 0 ? Math.max(...ends) : 0
  // Only the ranges shorter than the whole history are worth a button.
  const choices = ranges.filter(({ span }) => span < last - first)
  // Around a selected entry the last year says more than the whole history.
  const [range, setRange] = useState<Range>(
    selected != null && choices.some(({ value }) => value === "1y")
      ? "1y"
      : "all",
  )
  // Marker labels are measured in the game font: redraw once it loads.
  const [fontsLoaded, setFontsLoaded] = useState(false)
  useEffect(() => {
    let active = true
    void document.fonts.ready.then(() => {
      if (active) setFontsLoaded(true)
    })
    return () => {
      active = false
    }
  }, [])
  const span = ranges.find(({ value }) => value === range)!.span

  // The window in view: ending at the latest upload, or centred on the
  // selected entry, and never past either end of the history.
  // The window centres on the selected entry, but stays put while the
  // selection moves within it (a click on the chart shouldn't slide the
  // chart under the pointer): it follows only when the selection leaves it.
  const [anchor, setAnchor] = useState(selectedTime)
  const [from, to] = useMemo((): [number, number] => {
    if (!Number.isFinite(span) || span >= last - first) return [first, last]
    const end =
      anchor == null
        ? last
        : Math.min(last, Math.max(first + span, anchor + span / 2))
    return [end - span, end]
  }, [first, last, span, anchor])
  if (
    selectedTime != null &&
    selectedTime !== anchor &&
    (selectedTime < from || selectedTime > to)
  ) {
    setAnchor(selectedTime)
  }

  // The points in the window, plus the one before it, so the step line
  // enters from the left edge at the rating held at that time; and a copy
  // of the last one at the right edge, so it runs on to the edge too.
  const visible = useMemo(() => {
    const start = points.findIndex((p) => p.date.getTime() >= from)
    const inside = points
      .slice(Math.max(0, start === -1 ? points.length : start - 1))
      .filter((p) => p.date.getTime() <= to)
    const held = inside.at(-1)
    return held != null && held.date.getTime() < to
      ? [...inside, { date: new Date(to), rating: held.rating }]
      : inside
  }, [points, from, to])
  // The uploads in the window: what the pointer can land on.
  const uploads = useMemo(
    () =>
      points.filter((p) => p.date.getTime() >= from && p.date.getTime() <= to),
    [points, from, to],
  )
  const domain = useMemo(
    () => ratingDomain(visible, maxRating),
    [visible, maxRating],
  )
  // The rating held at the selected time: the last change at or before it.
  // An upload that left the rating unchanged has no point of its own, so
  // the ring sits on the step at the selected time rather than on a point.
  const selectedPoints = useMemo(() => {
    if (selectedTime == null) return []
    const held = points.findLast((p) => p.date.getTime() <= selectedTime)
    return held == null
      ? []
      : [{ date: new Date(selectedTime), rating: held.rating }]
  }, [points, selectedTime])
  const tickFormat = maxRating > 100 ? ",d" : undefined

  // The markers that overlap the window, each cut to it: the one already
  // running at the left edge starts there, without a rule.
  const markerSpans = useMemo(
    () =>
      (markers ?? []).flatMap((marker, i, all) => {
        const start = marker.date.getTime()
        const end = all[i + 1]?.date.getTime() ?? Infinity
        if (start > to || end <= from) return []
        return [
          {
            ...marker,
            ruled: start > from,
            from: new Date(Math.max(start, from)),
            span: Math.min(end, to) - Math.max(start, from),
          },
        ]
      }),
    [markers, from, to],
  )

  const formatRating = useCallback(
    (rating: number) =>
      maxRating > 100 ? rating.toLocaleString("en-US") : String(rating),
    [maxRating],
  )

  const options = useCallback(
    (width: number): Plot.PlotOptions => {
      const marginLeft = 56
      const marginRight = 20
      const plotWidth = width - marginLeft - marginRight
      // Name a marker only where its stretch of the chart fits the name,
      // or failing that its short name.
      // Labels wait for the font, so they are measured as drawn.
      const labels = markerSpans.flatMap((marker) => {
        if (!fontsLoaded) return []
        const room = (marker.span / (to - from)) * plotWidth
        const text = [marker.label, marker.shortLabel].find(
          (label) => label != null && labelWidth(label) <= room,
        )
        return text == null ? [] : [{ ...marker, text }]
      })
      return {
        height: compact
          ? Math.min(220, Math.max(160, Math.round(width * 0.25)))
          : Math.min(420, Math.max(280, Math.round(width * 0.45))),
        marginLeft,
        marginRight,
        // Room above the frame for the marker names.
        marginTop:
          labels.length > 0 || (!fontsLoaded && markerSpans.length > 0)
            ? 36
            : 20,
        x: {
          domain: [new Date(from), new Date(to)],
          label: null,
          type: "time",
        },
        y: {
          domain,
          grid: true,
          label: "Rating",
          tickFormat,
        },
        marks: [
          Plot.frame({ anchor: "bottom", className: classes.baseline }),
          Plot.ruleX(
            markerSpans.filter(({ ruled }) => ruled),
            { x: "from", className: classes.marker },
          ),
          Plot.text(labels, {
            x: "from",
            text: "text",
            frameAnchor: "top",
            lineAnchor: "bottom",
            textAnchor: "start",
            dx: 3,
            dy: -6,
            className: classes["marker-label"],
          }),
          // Rating changes only when the player uploads, so it holds level
          // between points: a step line, not diagonals.
          Plot.areaY(visible, {
            x: "date",
            y1: domain[0],
            y2: "rating",
            curve: "step-after",
            clip: true,
            className: classes.area,
          }),
          Plot.lineY(visible, {
            x: "date",
            y: "rating",
            curve: "step-after",
            clip: true,
            strokeWidth: 2,
            className: classes.line,
          }),
          // A lone point draws no line: mark it with a dot instead.
          Plot.dot(visible.length === 1 ? visible : [], {
            x: "date",
            y: "rating",
            r: 4,
            className: classes["pointer-dot"],
          }),
          // No dot per upload (hundreds blur into a band); the nearest one
          // shows under the pointer, with its date and rating.
          Plot.dot(
            uploads,
            Plot.pointerX({
              x: "date",
              y: "rating",
              r: 4,
              className: classes["pointer-dot"],
            }),
          ),
          Plot.tip(
            uploads,
            Plot.pointerX({
              x: "date",
              y: "rating",
              title: (p: RatingHistoryPoint) =>
                `${formatDate(p.date)}\nRating ${formatRating(p.rating)}`,
            }),
          ),
          selectedTime != null
            ? Plot.ruleX([new Date(selectedTime)], {
                className: classes["selected-rule"],
              })
            : null,
          Plot.dot(selectedPoints, {
            x: "date",
            y: "rating",
            r: 5,
            strokeWidth: 2.5,
            className: classes["selected-dot"],
          }),
        ],
      }
    },
    [
      compact,
      markerSpans,
      fontsLoaded,
      domain,
      from,
      to,
      visible,
      uploads,
      selectedTime,
      selectedPoints,
      tickFormat,
      formatRating,
    ],
  )

  return (
    <div className={className}>
      {choices.length > 0 ? (
        <SegmentGroup.Root
          aria-label="顯示範圍"
          className={classes.ranges}
          value={range}
          onValueChange={({ value }) => {
            if (value != null) setRange(value as Range)
          }}
        >
          {[...choices, ranges.at(-1)!].map(({ value, label }) => (
            <SegmentGroupItem key={value} value={value}>
              {label}
            </SegmentGroupItem>
          ))}
        </SegmentGroup.Root>
      ) : null}
      <ObservablePlot
        ariaLabel="Rating 歷史走勢圖"
        options={options}
        onValueClick={
          onSelect == null
            ? undefined
            : (value) => onSelect(value as RatingHistoryPoint)
        }
      />
    </div>
  )
}

export { RatingHistoryPlot }
export type { RatingHistoryMarker, RatingHistoryPoint }
