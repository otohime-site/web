import * as Plot from "@observablehq/plot"
import { useMemo } from "react"

import { ObservablePlot } from "../../common/components/ObservablePlot"

import classes from "./RatingDistribution.module.css"

export interface RatingRangeRow {
  start: number
  count: number
}

const tint = (color: string, strength: number) =>
  `color-mix(in oklab, ${color} ${strength}%, var(--c-surface-1))`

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
const frames = [
  { min: 12000, label: "銅", tints: [tint("#d86f3c", 20)] },
  { min: 13000, label: "銀", tints: [tint("#6fa3c8", 20)] },
  // Alternate orange-gold shades to distinguish the two 金 steps.
  {
    min: 14000,
    label: "金",
    tints: [tint("#f5ad00", 28), tint("#f5ad00", 18)],
  },
  // Paler yellow gives 白金 its shine and separates it from 金.
  {
    min: 14500,
    label: "白金",
    tints: [tint("#ffe43d", 34), tint("#ffe43d", 18)],
  },
  // The classic spectrum, soft. Yellow is skipped, so the step after
  // 白金's lemon doesn't read as more 白金.
  {
    min: 15000,
    label: "虹",
    tints: ["#ff5c5c", "#ff9a3d", "#45d97a", "#4a8dff"].map((color) =>
      tint(color, 24),
    ),
  },
  // The 虹極 frame's vivid magenta, green, cyan, electric blue and purple,
  // stronger than 虹.
  {
    min: 16000,
    label: "虹極",
    tints: ["#ff2ee6", "#3dff4f", "#12f2ff", "#2563ff", "#b02bff"].map(
      (color) => tint(color, 44),
    ),
  },
]

const firstStart = frames[0].min

const ratingTicks = (to: number, step: number) => {
  const ticks = []
  for (let tick = firstStart; tick <= to; tick += step) ticks.push(tick)
  return ticks
}

const getBands = (lastEnd: number) => {
  const bands = frames.map(({ min, label, tints }, index) => ({
    start: min,
    end: frames[index + 1]?.min ?? lastEnd,
    label,
    tints,
  }))
  const bandRects = bands.flatMap(({ start, end, tints }) => {
    const width = start < STEP_FROM ? end - start : STEP
    const rects = []
    for (let x = start; x < end; x += width) {
      rects.push({
        start: x,
        end: Math.min(x + width, end),
        fill: tints[rects.length % tints.length],
      })
    }
    return rects
  })
  return { bands, bandRects }
}

const barPosition = { x1: "start", x2: "end", y: "count" }
// Neutral bars keep frame colors in the background bands.
// Leave 2px between bars and round only the top corners.
const barOptions = {
  ...barPosition,
  insetLeft: 1,
  insetRight: 1,
  ry2: 3,
  fill: "currentColor",
}

interface RatingDistributionProps {
  // Rows must be in ascending start order for cumulative player shares.
  rows: RatingRangeRow[]
  // Rating points covered by each range.
  rangeWidth: number
}

const getDistribution = ({ rows, rangeWidth }: RatingDistributionProps) => {
  const total = rows.reduce((sum, row) => sum + row.count, 0)
  // Count lower ranges before computing each range's share of all players.
  let lower = 0
  let below = 0
  const bins = rows.flatMap(({ start, count }) => {
    const top = total > 0 ? (total - lower) / total : 0
    lower += count
    if (start < firstStart) {
      below += count
      return []
    }
    return [{ start, end: start + rangeWidth, count, top }]
  })
  const dataStart = bins[0]?.start ?? firstStart
  // Keep ranges the same width on sparse and full datasets unless a
  // player's rating extends the axis beyond AXIS_END.
  const lastEnd = Math.max(bins.at(-1)?.end ?? firstStart, AXIS_END)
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

  return {
    bins,
    total,
    below,
    dataStart,
    lastEnd,
    quantiles,
    maxCount,
    ...getBands(lastEnd),
  }
}

const RatingDistribution = ({ rows, rangeWidth }: RatingDistributionProps) => {
  const {
    bins,
    total,
    below,
    dataStart,
    lastEnd,
    quantiles,
    maxCount,
    bands,
    bandRects,
  } = useMemo(() => getDistribution({ rows, rangeWidth }), [rows, rangeWidth])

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
            ticks: ratingTicks(lastEnd, width < 600 ? 1000 : 500),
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
            Plot.ruleX(bands.slice(1), {
              x: "start",
              className: classes.edge,
              stroke: "currentColor",
              strokeWidth: 2,
            }),
            Plot.text(bands, {
              x: (band: (typeof bands)[number]) => (band.start + band.end) / 2,
              text: "label",
              frameAnchor: "top",
              dy: -16,
              className: classes["band-label"],
              fill: "currentColor",
            }),
            Plot.rectY(bins, {
              ...barOptions,
              className: classes.bars,
            }),
            // The bar under the pointer, darker.
            Plot.rectY(
              bins,
              Plot.pointerX({
                ...barOptions,
                className: classes["bar-active"],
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
                ...barPosition,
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
