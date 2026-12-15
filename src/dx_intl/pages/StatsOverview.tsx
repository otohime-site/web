import * as Plot from "@observablehq/plot"
import clsx from "clsx"
import { useMemo, useState } from "react"
import { useQuery } from "urql"

import { ObservablePlot } from "../../common/components/ObservablePlot"
import { PageMeta } from "../../common/components/PageMeta"
import { QueryResult } from "../../common/components/QueryResult"
import { ScrollableSegmentGroupRoot } from "../../common/components/ui/ScrollableSegmentGroupRoot"
import { SegmentGroupItem } from "../../common/components/ui/SegmentGroupItem"
import { Switch } from "../../common/components/ui/Switch"
import { graphql } from "../../graphql"
import { ChartBlock, chartBlockClasses } from "../components/ChartBlock"
import { flatSongsResult } from "../models/aggregation"
import { versionRewardTitle, versions } from "../models/constants"
import { dxIntlSongsDocument } from "../models/queries"

import statsClasses from "./Stats.module.css"
import classes from "./StatsOverview.module.css"

// Solid colors representing each maimai DX rating frame tier. Mirrors the
// (non-legacy) thresholds in components/Rating.tsx so the rating distribution
// chart reads like the in-game rating frames (normal → rainbow).
const ratingTiers: Array<{ max: number; color: string }> = [
  { max: 1000, color: "#9aa0a6" }, // normal (white/grey)
  { max: 2000, color: "#4f8edc" }, // blue
  { max: 4000, color: "#4caf50" }, // green
  { max: 7000, color: "#ff9800" }, // orange
  { max: 10000, color: "#e53935" }, // red
  { max: 12000, color: "#9c27b0" }, // purple
  { max: 13000, color: "#cd7f5a" }, // bronze
  { max: 14000, color: "#9fb6c0" }, // silver
  { max: 14500, color: "#ffc107" }, // gold
  { max: 15000, color: "#b0c4de" }, // platinum
]

// The rainbow frame (>= 15000) covers a wide rating span up to the ~16000 cap.
// A single flat color makes adjacent buckets blur together in the stacked bar,
// so map each bucket to a distinct hue across the spectrum (a real rainbow).
const RAINBOW_MIN = 15000
const RAINBOW_MAX = 16000
const rainbowColor = (value: number): string => {
  const t = Math.min(
    1,
    Math.max(0, (value - RAINBOW_MIN) / (RAINBOW_MAX - RAINBOW_MIN)),
  )
  // 0 -> red (0deg) through to violet (~300deg).
  const hue = t * 300
  return `hsl(${hue.toFixed(0)}, 85%, 60%)`
}

// Map a rating range string (e.g. "10000-10999") to its frame tier color by
// the numeric value parsed from the start of the label.
const rangeColor = (range?: string | null): string => {
  const value = parseInt(range ?? "", 10)
  if (Number.isNaN(value)) return ratingTiers[0].color
  if (value >= RAINBOW_MIN) return rainbowColor(value)
  return (ratingTiers.find((tier) => value < tier.max) ?? ratingTiers[0]).color
}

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
const baseAggregateDifficulties = [2, 3]
const reMasterDifficulty = 4

const dxIntlNewRatingStatsDocument = graphql(`
  query dxIntlNewRatingStats {
    dx_intl_new_rating_stats {
      range
      count
    }
  }
`)

const StatsOverview = () => {
  const [baseRatingResult] = useQuery({ query: dxIntlNewRatingStatsDocument })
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

  const baseRatingStats = baseRatingResult.data?.dx_intl_new_rating_stats ?? []
  const publicRatingStats = [...baseRatingStats].sort(
    (a, b) => parseInt(a.range ?? "", 10) - parseInt(b.range ?? "", 10),
  )
  const totalPlayers = baseRatingStats.reduce(
    (sum, curr) => sum + (curr.count ?? 0),
    0,
  )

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
        <QueryResult result={baseRatingResult}>
          <ObservablePlot
            ariaLabel="公開成績單玩家 Rating 分布長條圖"
            className={classes["rating-chart"]}
            options={(width) => ({
              color: { type: "identity" },
              height: Math.min(360, Math.max(260, Math.round(width * 0.4))),
              marginBottom: width < 600 ? 84 : 68,
              marginLeft: 56,
              x: {
                domain: publicRatingStats.map((stat) => stat.range ?? ""),
                label: "Rating",
                tickRotate: -45,
              },
              y: {
                grid: true,
                label: "公開玩家數",
                tickFormat: ",d",
              },
              marks: [
                Plot.barY(publicRatingStats, {
                  x: (stat) => stat.range ?? "",
                  y: (stat) => stat.count ?? 0,
                  fill: (stat) => rangeColor(stat.range),
                  inset: 1,
                  tip: {
                    format: {
                      x: (value) => `Rating ${value}`,
                      y: (value) => `${Number(value).toLocaleString()} 人`,
                    },
                  },
                }),
                Plot.ruleY([0]),
              ],
            })}
          />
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
