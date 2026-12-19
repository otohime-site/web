import clsx from "clsx"
import { useMemo } from "react"
import { Link } from "wouter"
import IconCircleOutline from "~icons/mdi/help-circle-outline"

import { formatDate } from "../../common/utils/datetime"
import apIcon from "../images/flags/ap.svg"
import {
  ESTIMATED_INTERNAL_LV,
  ScoreTableEntry,
  formatDxScoreRate,
  getCoverUrl,
  getDxStarScores,
  getRating,
} from "../models/aggregation"
import {
  RANK_CONST_BORDERS,
  RANK_SCORES,
  categories,
  comboFlags,
  versions,
} from "../models/constants"
import { getDxStarImage } from "./Flags"

import classes from "./ChartDetail.module.css"

// The gauge axis is linear in rating, so the fill and the border labels
// always agree and each border jump shows as a skip. Ratings below S
// would dwarf that scale, so the 0→S range is compressed into a
// fixed-width lead-in (on its own ground, like a broken axis). After
// CiRCLE the axis ends with a stub for the AP +1, sized as one rating
// unit on the same scale so it reads at the same weight as the skipped
// spans, and the bar only completes when the header's maximum is
// actually reached.
const GAUGE_LEAD = 0.15
const GAUGE_STOPS = RANK_SCORES.slice(3)

// The DX gauge uses the same broken axis: 0→85% (no star) is the
// compressed lead-in and 85%→100% is linear, so the star borders get
// room to read.
const DX_GAUGE_FLOOR = 0.85

const DxScoreGauge = ({ entry }: { entry: ScoreTableEntry }) => {
  const {
    dx_score: dxScore,
    max_dx_score: maxDxScore,
    dx_score_rate: dxScoreRate,
  } = entry
  const header = (
    <div className={classes["rating-header"]}>
      <h6>DX 分數</h6>
      <span className={classes["rating-value"]}>
        {dxScore ?? "—"}{" "}
        {maxDxScore != null ? (
          <span className={classes["rating-max"]}>
            / {maxDxScore}
            {dxScoreRate != null
              ? ` (${formatDxScoreRate(dxScoreRate)})`
              : null}
          </span>
        ) : null}
      </span>
    </div>
  )
  if (maxDxScore == null || maxDxScore <= 0) {
    return (
      <section className={classes.rating} aria-label="DX 分數">
        {header}
        <p className={classes["dx-missing"]}>尚無 DX 分數紀錄</p>
      </section>
    )
  }
  const pos = (value: number) => {
    const rate = value / maxDxScore
    return rate < DX_GAUGE_FLOOR
      ? GAUGE_LEAD * (rate / DX_GAUGE_FLOOR)
      : GAUGE_LEAD +
          ((rate - DX_GAUGE_FLOOR) / (1 - DX_GAUGE_FLOOR)) * (1 - GAUGE_LEAD)
  }
  const fill = Math.min(pos(dxScore ?? 0), 1)
  const stops = getDxStarScores(maxDxScore).map((minScore, index) => ({
    name: `★${index + 1}`,
    image: getDxStarImage(index + 1),
    minScore,
  }))
  return (
    <section className={classes.rating} aria-label="DX 分數">
      {header}
      <div className={classes.gauge}>
        {dxScore != null ? (
          <span className={classes.marker}>
            <span
              className={classes["marker-label"]}
              style={{
                left: `clamp(1rem, ${(fill * 100).toFixed(2)}%, calc(100% - 1rem))`,
              }}
            >
              {dxScore}
            </span>
            <span
              aria-hidden="true"
              className={clsx(classes["marker-pointer"], classes["dx-pointer"])}
              style={{ left: `${(fill * 100).toFixed(2)}%` }}
            />
          </span>
        ) : null}
        <div className={classes.track}>
          <span
            className={classes.lead}
            style={{ width: `${(GAUGE_LEAD * 100).toFixed(2)}%` }}
          />
          <span
            className={clsx(classes.fill, classes["dx-fill"])}
            style={{ width: `${(fill * 100).toFixed(2)}%` }}
          />
        </div>
        <ol className={clsx(classes.stops, classes["dx-stops"])}>
          {stops.map((stop) => (
            <li
              key={stop.name}
              data-achieved={
                dxScore != null && dxScore >= stop.minScore ? "" : undefined
              }
              style={{
                left: `clamp(1.25rem, ${(pos(stop.minScore) * 100).toFixed(2)}%, calc(100% - 1.25rem))`,
              }}
            >
              <img
                className={classes["dx-stop-icon"]}
                src={stop.image ?? undefined}
                alt={stop.name}
                title={`DX ${stop.name}`}
              />
              <span className={classes["stop-rating"]}>{stop.minScore}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

const ChartDetail = ({
  entry,
  showCover,
  afterCircle,
  ratingGroupTarget,
}: {
  entry: ScoreTableEntry
  // The table row already shows the cover, title, difficulty and
  // internal lv, so the detail only fills in what is missing there.
  showCover: boolean
  afterCircle: boolean
  ratingGroupTarget?: number
}) => {
  const internalLv = entry.internal_lv || ESTIMATED_INTERNAL_LV[entry.level]
  const score = entry.score ?? 0
  const apBonus = afterCircle && entry.combo_flag >= comboFlags.indexOf("ap")
  const { rating, maxRating, stops, gaps, fill, tail } = useMemo(() => {
    if (internalLv == null) {
      return {
        rating: 0,
        maxRating: 0,
        stops: [],
        gaps: [],
        fill: 0,
        tail: 0,
      }
    }
    const rating = getRating(internalLv, score, apBonus)
    // The formula caps the score at 100.5%; after CiRCLE the
    // theoretical maximum also counts the AP bonus.
    const maxRating = getRating(internalLv, 100.5, afterCircle)
    const ratingS = getRating(internalLv, 97)
    const ratingSssPlus = getRating(internalLv, 100.5)
    // One rating unit wide on the S→SSS+ scale: that span carries
    // `1 - GAUGE_LEAD - tail`, so an equal-weight tail solves to this.
    const tail = afterCircle
      ? (1 - GAUGE_LEAD) / (ratingSssPlus - ratingS + 1)
      : 0
    const ratingPos = (value: number) =>
      value < ratingS
        ? GAUGE_LEAD * (value / ratingS)
        : value <= ratingSssPlus
          ? GAUGE_LEAD +
            ((value - ratingS) / (ratingSssPlus - ratingS)) *
              (1 - GAUGE_LEAD - tail)
          : 1 - tail + (value - ratingSssPlus) * tail
    const stops = GAUGE_STOPS.map(({ score: minScore, rank: name }) => {
      const stopRating = getRating(internalLv, minScore)
      return { name, minScore, rating: stopRating, pos: ratingPos(stopRating) }
    })
    // Keep the rating axis unchanged, but mark values skipped when a rank
    // coefficient changes. Adjacent jumps (such as the two at 100.4999%
    // and 100.5%) are merged into one visible gap.
    const gaps = RANK_CONST_BORDERS.filter(
      ({ border }) => border >= 970000,
    ).reduce<Array<{ from: number; to: number; start: number; end: number }>>(
      (result, { border }) => {
        const from = getRating(internalLv, (border - 1) / 10000)
        const to = getRating(internalLv, border / 10000)
        if (to - from <= 1) return result
        const gap = {
          from,
          to,
          start: ratingPos(from),
          end: ratingPos(to),
        }
        const previous = result[result.length - 1]
        if (previous != null && gap.from <= previous.to) {
          previous.to = gap.to
          previous.end = gap.end
        } else {
          result.push(gap)
        }
        return result
      },
      [],
    )
    const fill = Math.min(ratingPos(rating), 1)
    return { rating, maxRating, stops, gaps, fill, tail }
  }, [internalLv, score, apBonus, afterCircle])

  if (internalLv == null) {
    return <></>
  }

  return (
    <div className={classes.detail}>
      <div className={classes.header}>
        {showCover ? <img src={getCoverUrl(entry.song_id)} alt="" /> : null}
        <Link href={`~/dxi/s/${entry.song_id.substring(0, 8)}`}>
          <p>{entry.artist ?? ""}</p>
          <p>
            {categories[entry.category]} / {versions[entry.version]}
          </p>
        </Link>
      </div>
      <div className={classes.statistics}>
        <dl className={classes.rates}>
          <div>
            <dt>Play</dt>
            <dd>{entry.play ?? 0}</dd>
          </div>
          <div>
            <dt>SSS Rate</dt>
            <dd>{((entry.sss_rate ?? 0) * 100).toFixed(1)}%</dd>
          </div>
          <div>
            <dt>FC Rate</dt>
            <dd>{((entry.fc_rate ?? 0) * 100).toFixed(1)}%</dd>
          </div>
          <div>
            <dt>AP Rate</dt>
            <dd>{((entry.ap_rate ?? 0) * 100).toFixed(1)}%</dd>
          </div>
        </dl>
        <div className={classes.metadata}>
          <dl className={classes["group-average"]}>
            <dt title="Rating Group Average">
              {ratingGroupTarget != null
                ? `${ratingGroupTarget} 平均`
                : "分組平均"}
            </dt>
            <dd>
              {entry.rating_group_average != null
                ? `${entry.rating_group_average.toFixed(4)}%`
                : "—"}
              {entry.rating_group_difference != null ? (
                <span
                  className={classes["average-diff"]}
                  title="Difference from current score"
                >
                  ({entry.rating_group_difference > 0 ? "+" : ""}
                  {entry.rating_group_difference.toFixed(4)}%)
                </span>
              ) : null}
            </dd>
          </dl>
          {entry.updated_at != null ? (
            <p className={classes["updated-at"]}>
              更新於{" "}
              <time dateTime={entry.updated_at}>
                {formatDate(new Date(entry.updated_at))}
              </time>
            </p>
          ) : null}
        </div>
      </div>
      <div className={classes.gauges}>
        <div className={classes["gauges-inner"]}>
          <section className={classes.rating} aria-label="Rating">
            <div className={classes["rating-header"]}>
              <h6>
                Rating{" "}
                <a
                  href="https://littlebtc.gitbook.io/otohime-docs/internal-lv"
                  target="_blank"
                  rel="noreferrer"
                  title="顯示相關說明"
                >
                  <IconCircleOutline />
                </a>
              </h6>
              <span className={classes["rating-value"]}>
                {rating}{" "}
                <span className={classes["rating-max"]}>/ {maxRating}</span>
              </span>
            </div>
            <div className={classes.gauge}>
              {entry.score != null ? (
                <span className={classes.marker}>
                  <span
                    className={classes["marker-label"]}
                    style={{
                      left: `clamp(0.75rem, ${(fill * 100).toFixed(2)}%, calc(100% - 0.75rem))`,
                    }}
                  >
                    {rating}
                  </span>
                  <span
                    aria-hidden="true"
                    className={classes["marker-pointer"]}
                    style={{ left: `${(fill * 100).toFixed(2)}%` }}
                  />
                </span>
              ) : null}
              <div className={classes.track}>
                <span
                  className={classes.lead}
                  style={{ width: `${(GAUGE_LEAD * 100).toFixed(2)}%` }}
                />
                <span
                  className={classes.fill}
                  style={{ width: `${(fill * 100).toFixed(2)}%` }}
                />
                {gaps.map((gap) => (
                  <span
                    key={`${gap.from}-${gap.to}`}
                    aria-label={`無法取得的 Rating：${gap.from} 到 ${gap.to}`}
                    className={classes.gap}
                    title={`Rating 跳躍：${gap.from} → ${gap.to}`}
                    style={{
                      left: `${(gap.start * 100).toFixed(2)}%`,
                      width: `${((gap.end - gap.start) * 100).toFixed(2)}%`,
                    }}
                  >
                    {gap.to > stops[0].rating ? `+${gap.to - gap.from}` : null}
                  </span>
                ))}
                {tail > 0 ? (
                  <span
                    className={classes["ap-tail"]}
                    data-achieved={apBonus ? "" : undefined}
                    title={
                      apBonus
                        ? "AP 加成：Rating 已 +1"
                        : "達成 AP / AP+ 時 Rating +1"
                    }
                    style={{ width: `${(tail * 100).toFixed(2)}%` }}
                  />
                ) : null}
              </div>
              <ol className={classes.stops}>
                {stops.map((stop, index) => {
                  // The last stop is the axis endpoint and carries the extra
                  // AP line, so it anchors to the right edge instead of being
                  // centred — a centred label that wide overflows the track.
                  const isLast = index === stops.length - 1
                  return (
                    <li
                      key={stop.name}
                      data-achieved={score >= stop.minScore ? "" : undefined}
                      data-endpoint={isLast ? "" : undefined}
                      style={
                        isLast
                          ? undefined
                          : {
                              left: `clamp(1.5rem, ${(stop.pos * 100).toFixed(2)}%, calc(100% - 1.75rem))`,
                            }
                      }
                    >
                      <span className={classes["stop-rank"]}>{stop.name}</span>
                      <span className={classes["stop-rating"]}>
                        {stop.rating}
                      </span>
                      {/* The AP bonus is just one more rating above SSS+, so it
                    reads as an extra line on that last stop. */}
                      {afterCircle && isLast ? (
                        <span
                          className={classes["ap-rating"]}
                          data-achieved={apBonus ? "" : undefined}
                          aria-label={`AP 加成 Rating：${maxRating}`}
                          title={
                            apBonus
                              ? "AP 加成：Rating 已 +1"
                              : "達成 AP / AP+ 時 Rating +1"
                          }
                        >
                          <img
                            className={classes["ap-icon"]}
                            src={apIcon}
                            alt=""
                            aria-hidden="true"
                          />
                          {maxRating}
                        </span>
                      ) : null}
                    </li>
                  )
                })}
              </ol>
            </div>
          </section>
          <DxScoreGauge entry={entry} />
        </div>
      </div>
      <Link
        className={classes["stats-link"]}
        href={`~/dxi/s/${entry.song_id.substring(0, 8)}`}
      >
        檢視統計
      </Link>
    </div>
  )
}

export default ChartDetail
