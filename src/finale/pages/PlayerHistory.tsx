import clsx from "clsx"
import { useMemo } from "react"
import { useQuery } from "urql"
import { Params, useLocation } from "wouter"
import IconNavigateNext from "~icons/mdi/navigate-next"

import { RatingHistoryPlot } from "../../common/components/RatingHistoryPlot"
import { Alert } from "../../common/components/ui/Alert"
import { formatDateTime } from "../../common/utils/datetime"
import TimelineCalendar from "../../dx_intl/components/TimelineCalendar"
import { ResultOf, graphql, readFragment } from "../../graphql"
import { ComboFlag, SyncFlag } from "../components/Flags"
import { flatSongsResult, getChartHash } from "../models/aggregation"
import {
  type Difficulty,
  classNames,
  comboFlags,
  difficulties,
  syncFlags,
  versionReleases,
} from "../models/constants"
import {
  finaleRecordsWithHistoryFields,
  finaleScoresWithHistoryFields,
} from "../models/fragments"
import { finaleSongsDocument } from "../models/queries"

import classes from "../../dx_intl/pages/PlayerHistory.module.css"
import tableClasses from "../components/PlayerScoreTable.module.css"

const versionMarkers = versionReleases.map(({ version, start }) => ({
  date: start,
  label: version,
  shortLabel: version.replace(/ PLUS$/, "+"),
}))

const finalePlayersTimelinesDocument = graphql(`
  query finalePlayersTimelines($nickname: String!) {
    finale_players_timelines(where: { nickname: { _eq: $nickname } }) {
      timelines
    }
  }
`)

const finalePlayerRatingGraphDocument = graphql(`
  query finalePlayerRatingGraph($nickname: String!) {
    finale_records_with_history(
      where: { finale_player: { nickname: { _eq: $nickname } } }
      order_by: { start: asc }
    ) {
      start
      rating
    }
  }
`)

const finalePlayerWithTimelineDocument = graphql(
  `
    query finalePlayerWithTimeline($nickname: String!, $time: timestamptz!) {
      beforeRecord: finale_records_with_history(
        where: {
          finale_player: { nickname: { _eq: $nickname } }
          end: { _eq: $time }
        }
      ) {
        ...finaleRecordsWithHistoryFields
      }
      afterRecord: finale_records_with_history(
        where: {
          finale_player: { nickname: { _eq: $nickname } }
          start: { _eq: $time }
        }
      ) {
        ...finaleRecordsWithHistoryFields
      }
      beforeScores: finale_scores_with_history(
        where: {
          finale_player: { nickname: { _eq: $nickname } }
          end: { _eq: $time }
        }
      ) {
        ...finaleScoresWithHistoryFields
      }
      afterScores: finale_scores_with_history(
        where: {
          finale_player: { nickname: { _eq: $nickname } }
          start: { _eq: $time }
        }
      ) {
        ...finaleScoresWithHistoryFields
      }
    }
  `,
  [finaleRecordsWithHistoryFields, finaleScoresWithHistoryFields],
)

interface HistoryEntry {
  score: number
  combo_flag: (typeof comboFlags)[number]
  sync_flag: (typeof syncFlags)[number]
}

const ChangeValue = ({
  before,
  after,
  changed = true,
  className,
}: {
  before: React.ReactNode
  after: React.ReactNode
  changed?: boolean
  className?: string
}) => (
  <span className={clsx(classes["change-value"], className)}>
    {changed ? (
      <>
        <span className={classes["change-before"]}>{before}</span>
        <IconNavigateNext aria-hidden className={classes["change-arrow"]} />
      </>
    ) : null}
    <strong className={classes["change-after"]}>{after}</strong>
  </span>
)

const emptyValue = <span className={classes.empty}>—</span>

// A flag, or a dash for none, so a flag lost or gained reads both ways.
const FlagValue = ({
  flag,
  type,
}: {
  flag: HistoryEntry["combo_flag"] | HistoryEntry["sync_flag"] | undefined
  type: "combo" | "sync"
}) =>
  !flag ? (
    <span aria-label={`無 ${type} 標記`} role="img">
      {emptyValue}
    </span>
  ) : (
    <span className={classes["flag-value"]}>
      {type === "combo" ? (
        <ComboFlag flag={flag as HistoryEntry["combo_flag"]} />
      ) : (
        <SyncFlag flag={flag as HistoryEntry["sync_flag"]} />
      )}
    </span>
  )

const ScoreChanges = ({
  before,
  after,
}: {
  before?: HistoryEntry
  after?: HistoryEntry
}) => (
  <div className={classes["score-changes"]}>
    <ChangeValue
      before={before == null ? emptyValue : `${before.score.toFixed(2)}%`}
      after={after == null ? emptyValue : `${after.score.toFixed(2)}%`}
      changed={before?.score !== after?.score}
      className={classes["score-change"]}
    />
    <div className={classes["flag-changes"]}>
      <ChangeValue
        before={<FlagValue flag={before?.combo_flag} type="combo" />}
        after={<FlagValue flag={after?.combo_flag} type="combo" />}
        changed={(before?.combo_flag ?? "") !== (after?.combo_flag ?? "")}
        className={classes["combo-change"]}
      />
      <span aria-hidden className={classes["flag-divider"]} />
      <ChangeValue
        before={<FlagValue flag={before?.sync_flag} type="sync" />}
        after={<FlagValue flag={after?.sync_flag} type="sync" />}
        changed={(before?.sync_flag ?? "") !== (after?.sync_flag ?? "")}
        className={classes["sync-change"]}
      />
    </div>
  </div>
)

const historyEntriesEqual = (
  before?: HistoryEntry,
  after?: HistoryEntry,
): boolean =>
  before?.score === after?.score &&
  before?.combo_flag === after?.combo_flag &&
  before?.sync_flag === after?.sync_flag

// Deal with timestamp precision for Postgres and JavaScript
const dateStringToHash = (str: string): string => {
  const decimalPart = parseInt(
    (str.match(/\.([0-9]+)/) ?? ["0"])[1].padEnd(6, "0"),
    10,
  )
  const withoutDecimalPartTime = new Date(
    str.replace(/\.([0-9]+)/, ""),
  ).getTime()
  const resultTime = withoutDecimalPartTime * 1000 + decimalPart
  return resultTime.toString(36)
}

const hashToDateString = (hash: string): string => {
  const resultTime = parseInt(hash, 36)
  if (isNaN(resultTime)) return ""
  const withoutDecimalPartTime = Math.floor(resultTime / 1000000) * 1000
  const decimalPart = resultTime % 1000000
  const intermediateStr = new Date(withoutDecimalPartTime).toISOString()
  const resultStr = intermediateStr.replace(
    /\.[0-9]+Z/,
    `.${decimalPart.toString(10).padStart(6, "0")}+00:00`,
  )
  return resultStr
}

const toHistoryMap = (
  scores: ReadonlyArray<ResultOf<typeof finaleScoresWithHistoryFields>>,
): Map<string, HistoryEntry> =>
  new Map(
    scores.map((score) => [
      getChartHash({
        song_id: score.song_id ?? -1,
        difficulty: score.difficulty ?? -1,
      }),
      {
        score: score.score ?? 0,
        combo_flag: (score.combo_flag ?? "") as HistoryEntry["combo_flag"],
        sync_flag: (score.sync_flag ?? "") as HistoryEntry["sync_flag"],
      },
    ]),
  )

type RecordWithHistory = ResultOf<typeof finaleRecordsWithHistoryFields>

const getRecordChanges = (
  before?: RecordWithHistory,
  after?: RecordWithHistory,
): { item: string; before: string; after: string }[] => {
  const results = []
  if (before?.card_name !== after?.card_name) {
    results.push({
      item: "卡名",
      before: before?.card_name ?? "",
      after: after?.card_name ?? "",
    })
  }
  if (before?.title !== after?.title) {
    results.push({
      item: "稱號",
      before: before?.title ?? "",
      after: after?.title ?? "",
    })
  }
  if (before?.rating != after?.rating) {
    results.push({
      item: "Rating",
      before: before?.rating != null ? before.rating.toFixed(2) : "",
      after: after?.rating != null ? after.rating.toFixed(2) : "",
    })
  }
  if (
    before?.max_rating != after?.max_rating &&
    (after?.max_rating ?? 0) >= 0
  ) {
    results.push({
      item: "Max Rating",
      before:
        before?.max_rating != null && before.max_rating >= 0
          ? before.max_rating.toFixed(2)
          : "",
      after:
        after?.max_rating != null && after.max_rating >= 0
          ? after.max_rating.toFixed(2)
          : "",
    })
  }
  if (before?.class !== after?.class && after?.class != null) {
    // Classes are stored as `<rank>_<colour>`; the rank names them.
    const className = (value?: string | null) =>
      value != null ? (classNames[value.split("_")[0]] ?? "") : ""
    results.push({
      item: "段位",
      before: className(before?.class),
      after: className(after.class),
    })
  }
  return results
}

// The history tab: a calendar of uploads beside the rating chart, and an
// upload's changes as cards.
const PlayerHistory = ({ params }: { params: Params }) => {
  const [, navigate] = useLocation()
  const nickname = params.nickname ?? ""
  const [songsResult] = useQuery({
    query: finaleSongsDocument,
    pause: params.hash == null,
  })
  const [timelinesResult] = useQuery({
    query: finalePlayersTimelinesDocument,
    variables: { nickname },
  })
  const [ratingGraphResult] = useQuery({
    query: finalePlayerRatingGraphDocument,
    variables: { nickname },
  })
  const [timelineResult] = useQuery({
    query: finalePlayerWithTimelineDocument,
    variables: { nickname, time: hashToDateString(params.hash ?? "") },
    pause: params.hash == null || params.hash.length === 0,
  })

  // Memoized so the chart only redraws when the history itself changes.
  const ratingPoints = useMemo(
    () =>
      (ratingGraphResult.data?.finale_records_with_history ?? [])
        .filter((record) => record.start != null && record.rating != null)
        .map((record) => ({
          date: new Date(record.start!),
          rating: record.rating!,
        })),
    [ratingGraphResult.data],
  )

  const flattedEntries = useMemo(
    () => flatSongsResult(songsResult.data),
    [songsResult],
  )

  const { beforeMap, afterMap } = useMemo(
    () => ({
      beforeMap: toHistoryMap(
        readFragment(
          finaleScoresWithHistoryFields,
          timelineResult.data?.beforeScores ?? [],
        ),
      ),
      afterMap: toHistoryMap(
        readFragment(
          finaleScoresWithHistoryFields,
          timelineResult.data?.afterScores ?? [],
        ),
      ),
    }),
    [timelineResult],
  )

  if (timelinesResult.error != null) {
    return <Alert severity="error">發生錯誤，請重試。</Alert>
  }
  if (timelinesResult.data == null) {
    return null
  }
  const outerTimelines = timelinesResult.data.finale_players_timelines[0]
  if (outerTimelines == null || outerTimelines.timelines == null) {
    return (
      <Alert severity="warning">
        沒有歷史紀錄。可能是還沒有上傳成績，或著成績單的隱私設定為「私人」。
      </Alert>
    )
  }

  const showTimelineResult = (
    data: ResultOf<typeof finalePlayerWithTimelineDocument>,
  ): React.ReactNode => {
    const recordChanges = getRecordChanges(
      readFragment(finaleRecordsWithHistoryFields, data.beforeRecord[0]),
      readFragment(finaleRecordsWithHistoryFields, data.afterRecord[0]),
    )
    const scoreChanges = flattedEntries.filter((entry) => {
      const before = beforeMap.get(entry.hash)
      const after = afterMap.get(entry.hash)
      return (
        (before != null || after != null) && !historyEntriesEqual(before, after)
      )
    })

    if (recordChanges.length === 0 && scoreChanges.length === 0) {
      return <p className={classes.empty}>這個時間點沒有可顯示的變更。</p>
    }

    return (
      <div className={classes["history-cards"]}>
        {recordChanges.length > 0 ? (
          <article
            className={clsx(
              classes["history-card"],
              classes["record-changes-card"],
            )}
          >
            <dl className={classes["record-changes"]}>
              {recordChanges.map((entry) => (
                <div key={entry.item} className={classes["record-change"]}>
                  <dt>{entry.item}</dt>
                  <dd>
                    <ChangeValue
                      before={entry.before || emptyValue}
                      after={entry.after || emptyValue}
                    />
                  </dd>
                </div>
              ))}
            </dl>
          </article>
        ) : null}
        {scoreChanges.map((entry) => (
          <article
            key={entry.hash}
            className={clsx(
              classes["history-card"],
              classes["score-change-card"],
            )}
          >
            {/* No covers or song pages for FiNALE: the title and chart. */}
            <div className={classes["song-summary"]}>
              <span className={classes["song-info"]}>
                <strong title={entry.title}>{entry.title}</strong>
                <span className={classes["song-meta"]}>
                  <span
                    className={clsx(
                      classes["song-difficulty"],
                      tableClasses[
                        `difficulty-${entry.difficulty as Difficulty}`
                      ],
                    )}
                  >
                    {difficulties[entry.difficulty]} {entry.level}
                  </span>
                </span>
              </span>
            </div>
            <ScoreChanges
              before={beforeMap.get(entry.hash)}
              after={afterMap.get(entry.hash)}
            />
          </article>
        ))}
      </div>
    )
  }

  const timelines = outerTimelines.timelines.map((time) => ({
    time,
    hash: dateStringToHash(time),
    label: formatDateTime(new Date(time)),
  }))
  const selectedTimeline = timelines.find(({ hash }) => hash === params.hash)
  const historyHref = (hash: string): string =>
    `/fin/p/${nickname}/history/${hash}`

  // A click on the chart opens the history entry nearest the upload under
  // the pointer.
  const openNearest = ({ date }: { date: Date }) => {
    const nearest = timelines.reduce<(typeof timelines)[number] | undefined>(
      (best, entry) =>
        best == null ||
        Math.abs(new Date(entry.time).getTime() - date.getTime()) <
          Math.abs(new Date(best.time).getTime() - date.getTime())
          ? entry
          : best,
      undefined,
    )
    if (nearest != null) navigate(`~${historyHref(nearest.hash)}`)
  }

  const ratingChart = (selected?: Date) =>
    ratingPoints.length > 0 ? (
      <RatingHistoryPlot
        className={clsx(
          classes["rating-chart"],
          selected != null && classes.compact,
        )}
        compact={selected != null}
        data={ratingPoints}
        markers={versionMarkers}
        maxRating={20}
        selected={selected}
        onSelect={openNearest}
      />
    ) : null

  return (
    <div className={classes["history-layout"]}>
      <nav aria-label="歷史紀錄時間" className={classes["timeline-rail"]}>
        <TimelineCalendar
          entries={timelines}
          hrefFor={historyHref}
          selectedHash={params.hash}
        />
      </nav>
      <div className={classes["history-content"]}>
        {selectedTimeline != null ? (
          <time
            className={classes["mobile-selected-time"]}
            dateTime={selectedTimeline.time}
          >
            {selectedTimeline.label}
          </time>
        ) : null}
        {params.hash == null ? (
          <div>
            <p>請選擇一個時間檢視該時間的歷程。</p>
            {ratingChart()}
          </div>
        ) : (
          <>
            {ratingChart(
              selectedTimeline != null
                ? new Date(selectedTimeline.time)
                : undefined,
            )}
            {timelineResult.data == null
              ? null
              : showTimelineResult(timelineResult.data)}
          </>
        )}
      </div>
    </div>
  )
}

export default PlayerHistory
