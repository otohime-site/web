import * as Plot from "@observablehq/plot"
import { useMemo } from "react"

import { ObservablePlot } from "../../common/components/ObservablePlot"
import { RANK_SCORES } from "../models/constants"

import classes from "./ScoreBands.module.css"

// One Rating range of dx_intl_score_per_rating_group for one chart: the
// players rated within ±125 of rating, and their scores' spread.
export interface ScoreBandBucket {
  rating: number
  count: number
  mean: number
  p10: number
  p25: number
  p50: number
  p75: number
  p90: number
}

// Ranges with fewer players than this are drawn faint, with a dashed
// median: with fewer, the median still goes up and down between ranges.
export const SCORE_BANDS_LOW_COUNT = 30

const MAX_SCORE = 101
const RATINGS = Array.from({ length: 11 }, (_, index) => 14000 + index * 250)
const X_DOMAIN: [number, number] = [14000, 16500]
const HEIGHT = 360
const MARGIN_TOP = 16
const MARGIN_BOTTOM = 32

// The grade lines: S and up, where the bands of most charts sit.
const thresholds = RANK_SCORES.filter(({ score }) => score >= 97).map(
  ({ score, rank }) => ({ score, label: rank }),
)
// When the grade labels would collide, only these stay, in this order of
// priority (S only when it has room), so the lines stay readable on wide
// score ranges.
const coreThresholds = ["SSS", "SSS+", "SS", "S"]
const LABEL_GAP_PX = 12
const MIN_GAP_PX = 10

const placeThresholds = (yDomain: [number, number]) => {
  const pxPerPoint =
    (HEIGHT - MARGIN_TOP - MARGIN_BOTTOM) / (yDomain[1] - yDomain[0])
  const visible = thresholds.filter(
    (threshold) =>
      threshold.score >= yDomain[0] && threshold.score <= yDomain[1],
  )
  const gaps = visible
    .slice(1)
    .map(
      (threshold, index) =>
        (threshold.score - visible[index].score) * pxPerPoint,
    )
  if (gaps.every((gap) => gap >= LABEL_GAP_PX)) return visible
  const placed: typeof thresholds = []
  for (const label of coreThresholds) {
    const threshold = visible.find((candidate) => candidate.label === label)
    if (threshold == null) continue
    const minGap = label === "S" ? LABEL_GAP_PX : MIN_GAP_PX
    if (
      placed.every(
        (other) =>
          Math.abs(other.score - threshold.score) * pxPerPoint >= minGap,
      )
    ) {
      placed.push(threshold)
    }
  }
  return placed
}

// Down to the lowest P10 among ranges with enough players, so one sparse
// tail doesn't squash the chart, but never above S (97).
const yDomainOf = (buckets: ScoreBandBucket[]): [number, number] => {
  if (buckets.length === 0) return [97, MAX_SCORE]
  const trusted = buckets.filter(
    (bucket) => bucket.count >= SCORE_BANDS_LOW_COUNT,
  )
  const pool = trusted.length > 0 ? trusted : buckets
  const low = Math.min(
    97,
    Math.max(
      Math.min(...pool.map((bucket) => bucket.p10)),
      Math.min(...pool.map((bucket) => bucket.p25)) - 5,
    ),
  )
  return [Math.floor(low * 2) / 2, MAX_SCORE]
}

type Flagged = ScoreBandBucket & { defined: boolean }

// The series in a solid part (ranges with enough players) and a faint part
// (every segment touching a sparse range); undefined points break a line.
const splitByCount = (buckets: ScoreBandBucket[]) => {
  const low = (index: number) =>
    (buckets[index]?.count ?? Infinity) < SCORE_BANDS_LOW_COUNT
  return {
    solid: buckets.map((bucket, index) => ({
      ...bucket,
      defined: !low(index),
    })),
    faint: buckets.map((bucket, index) => ({
      ...bucket,
      defined: low(index) || low(index - 1) || low(index + 1),
    })),
  }
}

const format = (value: number) => `${value.toFixed(4)}%`
const bucketTitle = (bucket: ScoreBandBucket) =>
  [
    `Rating ${bucket.rating - 125}–${bucket.rating + 124}`,
    `${bucket.count.toLocaleString()} 人` +
      (bucket.count < SCORE_BANDS_LOW_COUNT ? "（人數少）" : ""),
    `P90 ${format(bucket.p90)}`,
    `P75 ${format(bucket.p75)}`,
    `中位數 ${format(bucket.p50)}`,
    `P25 ${format(bucket.p25)}`,
    `P10 ${format(bucket.p10)}`,
    `平均 ${format(bucket.mean)}`,
  ].join("\n")

interface ScoreBandsProps {
  buckets: ScoreBandBucket[]
}

// The scores of each Rating range on one chart: P10–P90 and P25–P75 bands
// around the median, with the average as dots. The median leads because a
// few failed plays pull the average 1–3 points under it.
const ScoreBands = ({ buckets }: ScoreBandsProps) => {
  const options = useMemo(() => {
    const sorted = [...buckets].sort((a, b) => a.rating - b.rating)
    const yDomain = yDomainOf(sorted)
    const placed = placeThresholds(yDomain)
    const { solid, faint } = splitByCount(sorted)
    const band = (
      data: Flagged[],
      low: "p10" | "p25",
      high: "p90" | "p75",
      className: string,
    ) =>
      Plot.areaY(data, {
        x: "rating",
        y1: (bucket: Flagged) => (bucket.defined ? bucket[low] : NaN),
        y2: (bucket: Flagged) => (bucket.defined ? bucket[high] : NaN),
        className,
        fill: "currentColor",
        curve: "linear",
        clip: true,
      })
    const median = (data: Flagged[], className: string) =>
      Plot.lineY(data, {
        x: "rating",
        y: (bucket: Flagged) => (bucket.defined ? bucket.p50 : NaN),
        className,
        stroke: "currentColor",
        strokeWidth: 2,
        curve: "linear",
        clip: true,
      })
    return (width: number): Plot.PlotOptions => {
      const narrow = width < 520
      return {
        height: HEIGHT,
        marginTop: MARGIN_TOP,
        marginBottom: MARGIN_BOTTOM,
        marginLeft: 36,
        marginRight: 40,
        x: {
          domain: X_DOMAIN,
          ticks: RATINGS.filter((rating) => !narrow || rating % 500 === 0),
          tickFormat: "d",
          tickSize: 0,
          label: null,
        },
        y: {
          domain: yDomain,
          grid: true,
          tickSize: 0,
          ticks: narrow ? 5 : 8,
          label: null,
        },
        marks: [
          Plot.ruleY(placed, {
            y: "score",
            className: classes.grade,
            stroke: "currentColor",
            strokeWidth: 0.75,
            strokeDasharray: "2 3",
          }),
          Plot.text(placed, {
            y: "score",
            text: "label",
            frameAnchor: "right",
            textAnchor: "start",
            dx: 6,
            className: classes["grade-label"],
            fill: "currentColor",
          }),
          band(solid, "p10", "p90", classes.outer),
          band(faint, "p10", "p90", classes["outer-faint"]),
          band(solid, "p25", "p75", classes.inner),
          band(faint, "p25", "p75", classes["inner-faint"]),
          median(solid, classes.median),
          median(faint, classes["median-faint"]),
          Plot.dot(sorted, {
            x: "rating",
            y: "mean",
            r: 2,
            className: classes.mean,
            fill: "currentColor",
            fillOpacity: (bucket: ScoreBandBucket) =>
              bucket.count < SCORE_BANDS_LOW_COUNT ? 0.35 : 0.8,
            clip: true,
          }),
          Plot.ruleX(
            sorted,
            Plot.pointerX({
              x: "rating",
              className: classes.pointer,
              stroke: "currentColor",
            }),
          ),
          Plot.tip(
            sorted,
            Plot.pointerX({ x: "rating", y: "p50", title: bucketTitle }),
          ),
        ],
      }
    }
  }, [buckets])

  return (
    <>
      <div className={classes.legend}>
        <span>
          <i className={classes["swatch-outer"]} />
          P10–P90
        </span>
        <span>
          <i className={classes["swatch-inner"]} />
          P25–P75
        </span>
        <span>
          <i className={classes["swatch-median"]} />
          中位數
        </span>
        <span>
          <i className={classes["swatch-mean"]} />
          平均
        </span>
        <span>
          <i className={classes["swatch-faint"]} />
          未滿 {SCORE_BANDS_LOW_COUNT} 人
        </span>
      </div>
      <ObservablePlot
        ariaLabel="各 Rating 區間的達成率分數帶"
        className={classes.chart}
        options={options}
      />
    </>
  )
}

export default ScoreBands
