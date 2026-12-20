import * as Plot from "@observablehq/plot"
import { useMemo } from "react"

import { ObservablePlot } from "../../common/components/ObservablePlot"

import classes from "./RatingDistribution.module.css"

// A row of dx_intl_rating_distribution: players whose rating starts at
// range_start, in ranges rangeWidth wide. One row with a null range_start
// counts everyone below the first range.
export interface RatingRangeRow {
  range_start: number | null
  count: number
}

// A frame color mixed into the card's color by `strength` percent, so the
// bands follow the theme (dark tints in dark mode).
type Tint = { color: string; strength: number }

// The in-game frames from bronze up, as solid bands behind the bars, in
// colors from the frame images. Mirrors the thresholds in Rating.tsx; the
// last frame runs to the chart's end. Below 14000 a frame is one flat tint;
// from 14000, where most players are, every STEP of a frame takes the next
// of its tints in turn, so the Rating 目標 steps read without lines.
const STEP = 250
const STEP_FROM = 14000
// Where the axis ends at the least: international trails Japan, whose
// top players were at 16639 on 2026-12-20 (MAGiCAL), still under this.
const AXIS_END = 16750
// Top-share markers are read off the ranges, so with fewer players than
// this they would mark guesses rather than players.
const QUANTILE_MIN_PLAYERS = 20
const frames: Array<{ min: number; label: string; tints: Tint[] }> = [
  { min: 12000, label: "銅", tints: [{ color: "#d86f3c", strength: 20 }] },
  { min: 13000, label: "銀", tints: [{ color: "#6fa3c8", strength: 20 }] },
  // Orange-gold, a stronger and a lighter shade in turn.
  {
    min: 14000,
    label: "金",
    tints: [
      { color: "#f5ad00", strength: 28 },
      { color: "#f5ad00", strength: 18 },
    ],
  },
  // Paler, whiter lemon than 金, for the frame's shine.
  {
    min: 14500,
    label: "白金",
    tints: [
      { color: "#ffe43d", strength: 34 },
      { color: "#ffe43d", strength: 18 },
    ],
  },
  // The classic spectrum, soft. Yellow is skipped, so the step after
  // 白金's lemon doesn't read as more 白金.
  {
    min: 15000,
    label: "虹",
    tints: ["#ff5c5c", "#ff9a3d", "#45d97a", "#4a8dff"].map((color) => ({
      color,
      strength: 24,
    })),
  },
  // The 虹極 frame's vivid magenta, green, cyan, electric blue and purple,
  // stronger than 虹.
  {
    min: 16000,
    label: "虹極",
    tints: ["#ff2ee6", "#3dff4f", "#12f2ff", "#2563ff", "#b02bff"].map(
      (color) => ({ color, strength: 44 }),
    ),
  },
]

const tintColor = ({ color, strength }: Tint) =>
  `color-mix(in oklab, ${color} ${strength}%, var(--c-surface-1))`

const ratingTicks = (from: number, to: number, step: number) =>
  Array.from(
    { length: Math.floor((to - from) / step) + 1 },
    (_, index) => Math.ceil(from / step) * step + index * step,
  ).filter((tick) => tick <= to)

interface RatingDistributionProps {
  rows: RatingRangeRow[]
  // How much Rating each range covers.
  rangeWidth: number
}

// One series in a neutral gray, so the frames' colors stay in the bands.
const RatingDistribution = ({ rows, rangeWidth }: RatingDistributionProps) => {
  const { bins, below, total } = useMemo(() => {
    const total = rows.reduce((sum, row) => sum + row.count, 0)
    const below = rows.find((row) => row.range_start == null)?.count ?? 0
    const ranged = rows
      .flatMap((row) =>
        row.range_start == null
          ? []
          : [{ start: row.range_start, count: row.count }],
      )
      .toSorted((a, b) => b.start - a.start)
    // From the top down: the share of players rated this range or higher.
    let atOrAbove = 0
    const bins = ranged
      .map((bin) => {
        atOrAbove += bin.count
        return {
          ...bin,
          end: bin.start + rangeWidth,
          top: total > 0 ? atOrAbove / total : 0,
        }
      })
      .toReversed()
    return { bins, below, total }
  }, [rows, rangeWidth])

  const dataStart = bins[0]?.start ?? frames[0].min
  const dataEnd = bins[bins.length - 1]?.end ?? frames[0].min
  // The axis always covers at least the first frame up to AXIS_END, so a
  // range is drawn as wide on a thin data set (a new or test server) as on
  // the full one. Players below the first frame are counted in the note.
  const firstStart = Math.min(dataStart, frames[0].min)
  const lastEnd = Math.max(dataEnd, AXIS_END)
  const bands = frames
    .map((frame, index) => ({
      ...frame,
      start: Math.max(frame.min, firstStart),
      end: Math.min(frames[index + 1]?.min ?? lastEnd, lastEnd),
    }))
    .filter((band) => band.start < band.end)
  // The bands as rects: one per frame below STEP_FROM, one per STEP above.
  const bandRects = bands.flatMap((band) => {
    if (band.min < STEP_FROM) {
      return [
        { start: band.start, end: band.end, fill: tintColor(band.tints[0]) },
      ]
    }
    return Array.from(
      { length: Math.ceil((band.end - band.start) / STEP) },
      (_, index) => ({
        start: band.start + index * STEP,
        end: Math.min(band.start + (index + 1) * STEP, band.end),
        fill: tintColor(band.tints[index % band.tints.length]),
      }),
    )
  })
  // Where the top 10% / 25% / 50% / 75% of all players start, read off
  // the ranges: within a range, players are taken as spread evenly. A share
  // reaching below the first range has no marker.
  const quantiles = (
    total < QUANTILE_MIN_PLAYERS ? [] : [0.1, 0.25, 0.5, 0.75]
  ).flatMap((share, index) => {
    const bin = bins.find(
      (candidate) =>
        candidate.top >= share &&
        candidate.top - candidate.count / total < share,
    )
    if (bin == null || bin.count === 0) return []
    const aboveEnd = bin.top - bin.count / total
    const rating = Math.round(
      bin.end - ((share - aboveEnd) / (bin.count / total)) * rangeWidth,
    )
    // Neighbouring labels alternate rows, so close ones don't collide.
    return [{ share, rating, row: index % 2 }]
  })

  // Counts are whole players: with few of them, ask for no more ticks than
  // there are counts, so the axis doesn't repeat rounded fractions.
  const maxCount = Math.max(0, ...bins.map((bin) => bin.count))

  type Bin = (typeof bins)[number]
  const binTitle = (bin: Bin) =>
    `Rating ${bin.start}–${bin.end - 1}\n` +
    `${bin.count.toLocaleString()} 人・前 ${(bin.top * 100).toFixed(1)}%`

  return (
    <>
      <ObservablePlot
        ariaLabel="公開成績單玩家 Rating 分布圖"
        className={classes.chart}
        options={(width) => ({
          height: Math.min(360, Math.max(240, Math.round(width * 0.36))),
          marginTop: 28,
          marginLeft: 44,
          marginBottom: 36,
          x: {
            domain: [firstStart, lastEnd],
            label: "Rating",
            labelAnchor: "right",
            labelArrow: "none",
            // A tick every 500, or every 1000 on phones.
            ticks: ratingTicks(firstStart, lastEnd, width < 600 ? 1000 : 500),
            tickFormat: "d",
          },
          y: {
            grid: true,
            label: "玩家數",
            labelArrow: "none",
            nice: true,
            ticks: maxCount < 10 ? Math.max(1, maxCount) : undefined,
            tickFormat: ",d",
          },
          marks: [
            // The frames' bands, named above the plot. Without y, a rect
            // spans the plot's height.
            Plot.rect(bandRects, { x1: "start", x2: "end", fill: "fill" }),
            // A light line where each frame starts, over the bands and under
            // the bars.
            Plot.ruleX(
              bands.filter((band) => band.start > firstStart),
              {
                x: "start",
                className: classes.edge,
                stroke: "currentColor",
                strokeWidth: 2,
              },
            ),
            Plot.text(bands, {
              x: (band: (typeof bands)[number]) => (band.start + band.end) / 2,
              text: "label",
              frameAnchor: "top",
              dy: -16,
              className: classes["band-label"],
              fill: "currentColor",
            }),
            Plot.rectY(bins, {
              x1: "start",
              x2: "end",
              y: "count",
              // A 2px gap between bars, rounded at the top only.
              insetLeft: 1,
              insetRight: 1,
              ry2: 3,
              className: classes.bars,
              fill: "currentColor",
            }),
            // The bar under the pointer, darker.
            Plot.rectY(
              bins,
              Plot.pointerX({
                x1: "start",
                x2: "end",
                y: "count",
                insetLeft: 1,
                insetRight: 1,
                ry2: 3,
                className: classes["bar-active"],
                fill: "currentColor",
              }),
            ),
            Plot.ruleY([0]),
            // Top-share markers: reference lines over the data, each named
            // with its share and Rating.
            Plot.ruleX(quantiles, {
              x: "rating",
              className: classes.quantile,
              stroke: "currentColor",
              strokeWidth: 1.5,
              strokeDasharray: "6,4",
            }),
            ...[0, 1].map((row) =>
              Plot.text(
                quantiles.filter((q) => q.row === row),
                {
                  x: "rating",
                  text: (q: (typeof quantiles)[number]) =>
                    `前 ${q.share * 100}%\n${q.rating}`,
                  frameAnchor: "top",
                  textAnchor: "start",
                  lineAnchor: "top",
                  dx: 4,
                  dy: 4 + row * 28,
                  className: classes["quantile-label"],
                  fill: "currentColor",
                },
              ),
            ),
            Plot.tip(
              bins,
              Plot.pointerX({
                x1: "start",
                x2: "end",
                y: "count",
                title: binTitle,
              }),
            ),
          ],
        })}
      />
      {below > 0 ? (
        <p className={classes.note}>
          另有 {below.toLocaleString()} 位玩家（
          {((below / total) * 100).toFixed(1)}%）低於 {dataStart}
          ，未列在圖中。
        </p>
      ) : null}
    </>
  )
}

export default RatingDistribution
