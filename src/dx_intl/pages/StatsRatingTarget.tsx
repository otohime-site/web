import clsx from "clsx"
import { useMemo } from "react"
import { useQuery } from "urql"
import { Params, Redirect } from "wouter"
import { navigate } from "wouter/use-browser-location"

import { PageMeta } from "../../common/components/PageMeta"
import { QueryResult } from "../../common/components/QueryResult"
import { ScrollableSegmentGroupRoot } from "../../common/components/ui/ScrollableSegmentGroupRoot"
import { SegmentGroupItem } from "../../common/components/ui/SegmentGroupItem"
import { graphql } from "../../graphql"
import { ChartBlock, chartBlockClasses } from "../components/ChartBlock"
import { flatSongsResult, getChartHash } from "../models/aggregation"
import { RATING_TARGETS } from "../models/constants"
import { dxIntlSongsDocument } from "../models/queries"

import statsClasses from "./Stats.module.css"

const dxIntlRatingTargetStatsDocument = graphql(`
  query dxIntlRatingTargetStats($rating_target: Int!) {
    dx_intl_rating_target_stats(
      where: { rating_target: { _eq: $rating_target } }
      order_by: { count: desc }
    ) {
      song_id
      current_version
      deluxe
      difficulty
      count
      average_score
    }
  }
`)

type AggregatedRow = {
  chart: ReturnType<typeof flatSongsResult>[number]
  average_score: number
  count: number
}

const RatingTargetList = ({ rows }: { rows: AggregatedRow[] }) => (
  <ol className={chartBlockClasses["chart-blocks"]}>
    {rows.map((row, index) => (
      <li key={getChartHash(row.chart)}>
        <ChartBlock
          entry={row.chart}
          rank={index + 1}
          value={
            <span className={chartBlockClasses["chart-value-group"]}>
              <span>{`${row.count}`}</span>
              <span className={chartBlockClasses["chart-value-sub"]}>
                {`${row.average_score.toFixed(4)}%`}
              </span>
            </span>
          }
        />
      </li>
    ))}
  </ol>
)

const StatsRatingTarget = ({ params }: { params: Params }) => {
  const rating = parseInt(params.rating ?? "", 10)
  const [ratingTargetStatsResult] = useQuery({
    query: dxIntlRatingTargetStatsDocument,
    variables: { rating_target: rating },
  })
  const [songsResult] = useQuery({ query: dxIntlSongsDocument })
  const chartMap = useMemo(
    () =>
      new Map(
        flatSongsResult(songsResult.data).map((entry) => [
          getChartHash(entry),
          entry,
        ]),
      ),
    [songsResult],
  )

  const aggregatedStats = useMemo(() => {
    const stats =
      ratingTargetStatsResult.data?.dx_intl_rating_target_stats ?? []
    return stats.flatMap((row) => {
      if (row.song_id == null || row.deluxe == null || row.difficulty == null)
        return []
      const chart = chartMap.get(
        getChartHash({
          song_id: row.song_id,
          deluxe: row.deluxe,
          difficulty: row.difficulty,
        }),
      )
      if (!chart) return []
      return [
        {
          chart,
          average_score: Number(row.average_score ?? 0),
          count: row.count ?? 0,
          current_version: row.current_version ?? false,
        },
      ]
    })
  }, [ratingTargetStatsResult, chartMap])

  if (!RATING_TARGETS.includes(rating)) {
    return <Redirect to="~/dxi/s/rt/14000" />
  }

  const newStats = aggregatedStats.filter((r) => r.current_version)
  const oldStats = aggregatedStats.filter((r) => !r.current_version)

  return (
    <>
      <PageMeta
        canonicalPath={`/dxi/s/rt/${rating}`}
        description={`查看 Otohime 公開成績單中，maimai DX Rating ${rating}（正負 125 分）玩家最常見的 Best 50 組成曲。`}
        title={`Rating ${rating} Best 50 組成曲 - maimai DX 玩家統計 - Otohime`}
      />
      <main>
        <header className={statsClasses["page-header"]}>
          <h3>Rating 別 Best 50 組成曲</h3>
          <p>
            列出最新一次改版後，每個 Rating 目標玩家（取正負 125 分）最常出現的
            Best 50 組成曲。
          </p>
        </header>
        <div className={statsClasses["page-controls"]}>
          <ScrollableSegmentGroupRoot
            value={String(rating)}
            onValueChange={({ value }) => {
              navigate(`/dxi/s/rt/${value}`)
            }}
          >
            {RATING_TARGETS.map((target) => (
              <SegmentGroupItem key={target} value={String(target)}>
                {target}
              </SegmentGroupItem>
            ))}
          </ScrollableSegmentGroupRoot>
        </div>
        <QueryResult result={ratingTargetStatsResult}>
          {(
            [
              ["新曲", newStats],
              ["舊曲", oldStats],
            ] as const
          ).map(([label, rows]) => (
            <section key={label} className={clsx("card", statsClasses.section)}>
              <div className={statsClasses["section-header"]}>
                <h4>
                  {label} ({rows.length})
                </h4>
                <p>數字為納入組成的玩家數，以及他們的平均成績。</p>
              </div>
              <RatingTargetList rows={rows} />
            </section>
          ))}
        </QueryResult>
      </main>
    </>
  )
}

export default StatsRatingTarget
