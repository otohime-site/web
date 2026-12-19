import clsx from "clsx"
import { useMemo, useState } from "react"
import { useQuery } from "urql"

import { PageMeta } from "../../common/components/PageMeta"
import { QueryResult } from "../../common/components/QueryResult"
import { ScrollableSegmentGroupRoot } from "../../common/components/ui/ScrollableSegmentGroupRoot"
import { SegmentGroupItem } from "../../common/components/ui/SegmentGroupItem"
import { Switch } from "../../common/components/ui/Switch"
import { graphql } from "../../graphql"
import { ChartBlock, chartBlockClasses } from "../components/ChartBlock"
import RatingDistribution, {
  type RatingRangeRow,
} from "../components/RatingDistribution"
import { flatSongsResult } from "../models/aggregation"
import { versionRewardTitle, versions } from "../models/constants"
import { dxIntlSongsDocument } from "../models/queries"

import statsClasses from "./Stats.module.css"
import classes from "./StatsOverview.module.css"

type RateKey = "sss" | "fc" | "ap"

const rateOptions: Record<
  RateKey,
  { label: string; field: "sss_rate" | "fc_rate" | "ap_rate" }
> = {
  sss: { label: "SSS", field: "sss_rate" },
  fc: { label: "FC", field: "fc_rate" },
  ap: { label: "AP", field: "ap_rate" },
}

const rateKeys = Object.keys(rateOptions) as RateKey[]

// Public players with a current (non-legacy) rating, in 125-wide ranges
// from the lowest rating to the highest, empty ranges included.
const dxIntlRatingDistributionDocument = graphql(`
  query dxIntlRatingDistribution {
    dx_intl_rating_distribution(order_by: { rating_min: asc }) {
      rating_min
      rating_max
      count
    }
  }
`)
const ratingRangeWidth = 125
// The chart starts at the first frame (銅); ranges below it are counted in
// one row with a null range_start.
const ratingChartFrom = 12000
const baseAggregateDifficulties = [2, 3]
const reMasterDifficulty = 4

const StatsOverview = () => {
  const [ratingResult] = useQuery({
    query: dxIntlRatingDistributionDocument,
  })
  const [songsResult] = useQuery({ query: dxIntlSongsDocument })
  const flattedEntries = useMemo(
    () => flatSongsResult(songsResult.data),
    [songsResult.data],
  )
  const mostPlayedEntries = useMemo(
    () =>
      [...flattedEntries]
        .filter((entry) => entry.play != null && entry.play > 0)
        .sort((a, b) =>
          (b.play ?? 0) !== (a.play ?? 0)
            ? (b.play ?? 0) - (a.play ?? 0)
            : a.order !== b.order
              ? a.order - b.order
              : a.difficulty - b.difficulty,
        )
        .slice(0, 50),
    [flattedEntries],
  )

  const availableVersions = useMemo(() => {
    const set = new Set<number>()
    for (const entry of flattedEntries) {
      if (
        entry.difficulty >= 2 &&
        entry.difficulty <= reMasterDifficulty &&
        entry.play != null &&
        entry.play > 0
      ) {
        set.add(entry.version)
      }
    }
    return [...set].sort((a, b) => a - b)
  }, [flattedEntries])

  const [selectedVersion, setSelectedVersion] = useState<number | null>(null)
  const [includeReMaster, setIncludeReMaster] = useState(false)
  const activeVersion =
    selectedVersion != null && availableVersions.includes(selectedVersion)
      ? selectedVersion
      : (availableVersions[availableVersions.length - 1] ?? null)

  const leastRateEntriesByRate = useMemo(() => {
    if (activeVersion == null) {
      return { sss: [], fc: [], ap: [] } as Record<
        RateKey,
        typeof flattedEntries
      >
    }
    const includedDifficulties = includeReMaster
      ? [...baseAggregateDifficulties, reMasterDifficulty]
      : baseAggregateDifficulties
    const activeVersionEntries = flattedEntries.filter(
      (entry) =>
        entry.version === activeVersion &&
        includedDifficulties.includes(entry.difficulty) &&
        entry.play != null &&
        entry.play > 0,
    )

    return Object.fromEntries(
      rateKeys.map((key) => {
        const field = rateOptions[key].field
        return [
          key,
          [...activeVersionEntries]
            .sort((a, b) => {
              const ra = a[field] ?? 0
              const rb = b[field] ?? 0
              if (ra !== rb) return ra - rb
              if (a.order !== b.order) return a.order - b.order
              return a.difficulty - b.difficulty
            })
            .slice(0, 15),
        ]
      }),
    ) as Record<RateKey, typeof flattedEntries>
  }, [flattedEntries, activeVersion, includeReMaster])

  const ratingRows = useMemo(() => {
    const ranges = ratingResult.data?.dx_intl_rating_distribution ?? []
    let below = 0
    const rows: RatingRangeRow[] = []
    for (const range of ranges) {
      if (range.rating_min == null) continue
      const count = Number(range.count ?? 0)
      if (range.rating_min < ratingChartFrom) {
        below += count
      } else {
        rows.push({ range_start: range.rating_min, count })
      }
    }
    return below > 0 ? [{ range_start: null, count: below }, ...rows] : rows
  }, [ratingResult.data])
  const totalPlayers = ratingRows.reduce((sum, row) => sum + row.count, 0)

  return (
    <main>
      <PageMeta
        canonicalPath="/dxi"
        description="Otohime 的 maimai DX 國際版玩家 Rating、熱門譜面與達成率統計。"
        title="maimai DX 國際版玩家統計 - Otohime"
      />
      <header className={statsClasses["page-header"]}>
        <h3>maimai DX 國際版玩家統計</h3>
        <p>
          只計算已在本站登錄且公開的成績單。Rating 相關的統計只計入 Splash PLUS
          改制後的玩家。
        </p>
      </header>
      <section className={clsx("card", statsClasses.section)}>
        <div className={statsClasses["section-header"]}>
          <h4>Rating 分布</h4>
          <p>
            公開成績單玩家總數{" "}
            <strong className={classes.total}>
              {totalPlayers.toLocaleString()}
            </strong>
          </p>
        </div>
        <QueryResult result={ratingResult}>
          <RatingDistribution rows={ratingRows} rangeWidth={ratingRangeWidth} />
        </QueryResult>
      </section>
      <section className={clsx("card", statsClasses.section)}>
        <div className={statsClasses["section-header"]}>
          <h4>最多人遊玩的譜面</h4>
          <p>依照公開成績單中的遊玩人數排序。</p>
        </div>
        <QueryResult result={songsResult}>
          <ol className={chartBlockClasses["chart-blocks"]}>
            {mostPlayedEntries.map((entry, index) => (
              <li key={entry.hash}>
                <ChartBlock
                  entry={entry}
                  rank={index + 1}
                  value={entry.play ?? 0}
                />
              </li>
            ))}
          </ol>
        </QueryResult>
      </section>
      <section className={clsx("card", statsClasses.section)}>
        <div className={statsClasses["section-header"]}>
          <h4>各版本 SSS / FC / AP 率最低 15 譜面</h4>
          <p>僅計算公開成績單中有遊玩過的 EXPERT、MASTER 譜面。</p>
        </div>
        <QueryResult result={songsResult}>
          <div className={classes["least-rate-controls"]}>
            <ScrollableSegmentGroupRoot
              value={activeVersion != null ? `${activeVersion}` : ""}
              onValueChange={({ value }) => {
                if (value) setSelectedVersion(parseInt(value, 10))
              }}
            >
              {availableVersions.map((ver) => (
                <SegmentGroupItem key={ver} value={`${ver}`}>
                  {versions[ver] ?? `v${ver}`}
                </SegmentGroupItem>
              ))}
            </ScrollableSegmentGroupRoot>
            <Switch
              checked={includeReMaster}
              onCheckedChange={(event) => {
                setIncludeReMaster(event.checked)
              }}
            >
              包含 Re:MASTER
            </Switch>
          </div>
          <div className={classes["least-rate-grid"]}>
            {rateKeys.map((key) => {
              const reward =
                !includeReMaster && activeVersion != null
                  ? versionRewardTitle(activeVersion, key)
                  : null
              return (
                <section key={key} className={classes["least-rate-column"]}>
                  <h5>
                    {rateOptions[key].label} Rate
                    {reward != null ? ` (${reward})` : null}
                  </h5>
                  <ol
                    className={`${chartBlockClasses["chart-blocks"]} ${chartBlockClasses["chart-blocks-single"]}`}
                  >
                    {leastRateEntriesByRate[key].map((entry, index) => (
                      <li key={entry.hash}>
                        <ChartBlock
                          entry={entry}
                          rank={index + 1}
                          value={`${(
                            (entry[rateOptions[key].field] ?? 0) * 100
                          ).toFixed(1)}%`}
                        />
                      </li>
                    ))}
                  </ol>
                </section>
              )
            })}
          </div>
        </QueryResult>
      </section>
    </main>
  )
}

export default StatsOverview
